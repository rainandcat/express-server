import { Prisma, PrismaClient } from '@prisma/client'
import { ResourceError } from './resourceError'
import { flatten } from './legacyData'
import { recordChange } from './history'

export const defaultProject = 'default'
export const defaultEnvironment = 'default-development'

export async function seedDatabase(client: PrismaClient) {
  await client.$transaction(async (tx) => {
    await tx.project.upsert({
      where: { id: defaultProject },
      update: {},
      create: { id: defaultProject, name: 'Default project' },
    })
    for (const name of ['Development', 'Staging', 'Production']) {
      const id = defaultProject + '-' + name.toLowerCase()
      await tx.environment.upsert({
        where: { id },
        update: {},
        create: { id, name, projectId: defaultProject },
      })
      await tx.configDocument.upsert({
        where: { environmentId: id },
        update: {},
        create: { environmentId: id, data: {} },
      })
    }
  })
}

export function createRepository(
  client: PrismaClient,
  environmentId = defaultEnvironment
) {
  function where() {
    return { environmentId }
  }

  async function read() {
    return (await client.configDocument.findUniqueOrThrow({ where: where() }))
      .data
  }

  async function change(
    update: (data: Prisma.JsonValue) => Prisma.InputJsonValue
  ) {
    await client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "environmentId" FROM "ConfigDocument" WHERE "environmentId" = ${environmentId} FOR UPDATE`
      const saved = await tx.configDocument.findUniqueOrThrow({
        where: where(),
      })
      await tx.configDocument.update({
        where: where(),
        data: { data: update(saved.data) },
      })
    })
  }

  async function importDocument(data: Prisma.JsonObject, hash: string) {
    return client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Environment" WHERE "id" = ${environmentId} FOR UPDATE`
      await tx.$queryRaw`SELECT "environmentId" FROM "ConfigDocument" WHERE "environmentId" = ${environmentId} FOR UPDATE`
      const saved = await tx.configDocument.findUniqueOrThrow({
        where: where(),
      })
      if (saved.importedHash === hash) return false
      if (saved.importedHash || JSON.stringify(saved.data) !== '{}') {
        throw new ResourceError(409, 'Import requires an empty environment.')
      }
      if (await tx.setting.count({ where: { environmentId } })) {
        throw new ResourceError(409, 'Import requires an empty environment.')
      }
      const imported = await tx.setting.createManyAndReturn({
        data: flatten(data).map(({ key, value }) => ({
          environmentId,
          key,
          value,
          displayValue: String(value),
          type: typeof value === 'number' ? 'Number' : 'String',
        })),
      })
      for (const row of imported) await recordChange(tx, row, 'Import')
      await tx.configDocument.update({
        where: where(),
        data: { data, importedHash: hash },
      })
      return true
    })
  }

  return { read, change, importDocument }
}

export type Repository = ReturnType<typeof createRepository>
