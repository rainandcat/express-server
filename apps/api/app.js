const express = require('express')
const config = require('./config')
const router = require('./routes')
const { createStore } = require('./utils/fileAsync')
const { ResourceError } = require('./utils/dataProcessing')

function createApp(store = createStore(config.jsonPath)) {
  const app = express()
  app.locals.store = store
  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))
  app.use('/', router)
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof ResourceError)
      return res.status(error.status).json({ error: error.message })
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'Invalid request.' })
    }
    console.error(error)
    res.status(500).json({ error: 'Could not access configuration.' })
  })
  return app
}

if (require.main === module) {
  createApp().listen(config.port, () =>
    console.log('API running on port ' + config.port)
  )
}

module.exports = { createApp }
