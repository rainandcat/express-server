import { PrismaClient } from '@prisma/client'
import { createApp } from './app'
import { createRepository } from './repository'

const port = Number(process.env.PORT ?? 3030)
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw new Error('Invalid port.')

const client = new PrismaClient()
const server = createApp(createRepository(client), client).listen(port, () => {
  console.log('API running on port ' + port)
})

function shutdown() {
  server.close(() => void client.$disconnect())
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
