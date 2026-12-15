import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
import { createRepository, seedDatabase } from './repository'
import { flatten, validateDocument } from './legacyData'
import { ResourceError } from './resourceError'
import { ensureUser } from './auth'
import { resetDemo } from './demo'
import { createSettings } from './settings'
import { defaultEnvironment } from './repository'

export async function importJsonFile(client: PrismaClient, filename: string) {
  const bytes = await readFile(filename)
  let input
  try {
    input = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new ResourceError(400, 'Invalid JSON file.')
  }
  const data = validateDocument(input)
  const hash = createHash('sha256').update(bytes).digest('hex')
  return createRepository(client).importDocument(data, hash)
}

export async function compareJsonFile(client: PrismaClient, filename: string) {
  const input = validateDocument(
    JSON.parse((await readFile(filename, 'utf8')).replace(/^\uFEFF/, ''))
  )
  const expected = new Map(flatten(input).map(({ key, value }) => [key, value]))
  const rows = (await createSettings(client, defaultEnvironment).exportAll())
    .settings
  if (
    rows.length !== expected.size ||
    rows.some(
      ({ key, value, type }) =>
        expected.get(key) !== value ||
        type !== (typeof value === 'number' ? 'Number' : 'String')
    )
  ) {
    throw new Error('Database differs from JSON input.')
  }
  return rows.length
}

async function run() {
  const [command, filename] = process.argv.slice(2)
  const client = new PrismaClient()
  try {
    if (command === 'seed') {
      await seedDatabase(client)
      const email = process.env.INITIAL_ADMIN_EMAIL
      const password = process.env.INITIAL_ADMIN_PASSWORD
      if (email && password) {
        const user = await ensureUser(client, email, password)
        await client.membership.upsert({
          where: {
            projectId_userId: { projectId: 'default', userId: user.id },
          },
          create: { projectId: 'default', userId: user.id, role: 'Admin' },
          update: {},
        })
      } else if (email || password) {
        throw new Error(
          'Set both INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD.'
        )
      }
    } else if (command === 'demo') {
      await resetDemo(client)
      console.log('Interview demo reset.')
    } else if (command === 'import' && filename)
      console.log(
        (await importJsonFile(client, filename))
          ? 'Imported JSON.'
          : 'Source was already imported.'
      )
    else if (command === 'compare' && filename)
      console.log(
        'Matching entries: ' + (await compareJsonFile(client, filename))
      )
    else throw new Error('Use seed, demo, import <file>, or compare <file>.')
  } finally {
    await client.$disconnect()
  }
}

if (require.main === module) {
  run().catch((error: Error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
