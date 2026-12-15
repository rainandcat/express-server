import express, { type ErrorRequestHandler } from 'express'
import { createRoutes } from './controller'
import { createResourceService } from './service'
import type { Repository } from './repository'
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

export function createApp(repository: Repository) {
  const app = express()
  app.use(express.json())
  app.use(createRoutes(createResourceService(repository)))
  app.use(handleError)
  return app
}
