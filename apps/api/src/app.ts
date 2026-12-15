import express, { type ErrorRequestHandler } from 'express'
import type { PrismaClient } from '@prisma/client'
import { createAuth } from './auth'
import { projectRoutes } from './projects'
import { defaultProject } from './repository'
import { ResourceError } from './resourceError'

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof ResourceError) {
    res.status(error.status).json({ error: error.message })
    return
  }
  if (
    Number.isInteger(error?.status) &&
    error.status >= 400 &&
    error.status < 500
  ) {
    res.status(error.status).json({ error: 'Invalid request.' })
    return
  }
  console.error(
    'Could not access configuration.',
    error instanceof Error ? error.name : ''
  )
  res.status(500).json({ error: 'Could not access configuration.' })
}

export function createApp(client: PrismaClient) {
  const app = express()
  const auth = createAuth(client, defaultProject)
  app.use(express.json())
  app.get('/health', async (_req, res) => {
    try {
      await client.$queryRaw`SELECT 1`
      res.json({ status: 'ok' })
    } catch {
      res.status(503).json({ status: 'unavailable' })
    }
  })
  app.use(auth.routes)
  app.use(projectRoutes(client, auth))
  app.use(handleError)
  return app
}
