import path from 'node:path'
import { Router, type RequestHandler } from 'express'
import type { UpdateMethod } from './legacyData'
import type { createResourceService } from './service'

export function createRoutes(
  service: ReturnType<typeof createResourceService>
) {
  const router = Router()
  router.get('/', (_req, res) => {
    res.send('JSON Config Manager API')
  })
  router.get('/download/example', (_req, res) => {
    res.download(path.resolve(__dirname, '../file/example.xlsx'))
  })
  router.get('/resources', async (_req, res, next) => {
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
  router.post('/resources', change('POST'))
  router.put('/resources/:key', change('PUT'))
  router.delete('/resources/:key', change('DELETE'))
  return router
}
