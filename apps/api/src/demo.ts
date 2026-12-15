import type { PrismaClient } from '@prisma/client'
import { ensureUser } from './auth'
import { recordChange } from './history'

const projectId = 'interview-demo'

export async function resetDemo(client: PrismaClient) {
  if (process.env.ALLOW_DEMO_RESET !== 'true') {
    throw new Error('Set ALLOW_DEMO_RESET=true for a local interview database.')
  }

  const demoPassword = process.env.DEMO_PASSWORD
  if (!demoPassword) throw new Error('Set a local DEMO_PASSWORD.')

  const accounts = await Promise.all(
    (['Admin', 'Editor', 'Viewer'] as const).map(async (role) => ({
      role,
      user: await ensureUser(
        client,
        'demo-' + role.toLowerCase() + '@example.test',
        demoPassword
      ),
    }))
  )
  await client.$transaction(async (tx) => {
    await tx.project.upsert({
      where: { id: projectId },
      create: { id: projectId, name: 'Interview demo' },
      update: {},
    })
    await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectId} FOR UPDATE`
    await tx.environment.deleteMany({ where: { projectId } })
    await tx.membership.deleteMany({ where: { projectId } })
    await tx.membership.createMany({
      data: accounts.map(({ role, user }) => ({
        projectId,
        role,
        userId: user.id,
      })),
    })
    for (const [name, value] of [
      ['Development', 'Draft'],
      ['Staging', 'Hello'],
      ['Production', 'Production stable'],
    ]) {
      const environmentId = projectId + '-' + name.toLowerCase()
      await tx.environment.create({
        data: { id: environmentId, name, projectId },
      })
      const rows = await tx.setting.createManyAndReturn({
        data: [
          {
            environmentId,
            key: 'feature.banner',
            type: 'String',
            value,
            displayValue: value,
          },
          {
            environmentId,
            key: 'feature.enabled',
            type: 'Boolean',
            value: false,
            displayValue: 'false',
          },
          {
            environmentId,
            key: 'release.limit',
            type: 'Number',
            value: 0,
            displayValue: '0',
          },
          {
            environmentId,
            key: 'layout.menu',
            type: 'JSON',
            value: { links: ['Overview', 'Support'] },
            displayValue: '{"links":["Overview","Support"]}',
          },
        ],
      })
      for (const row of rows) await recordChange(tx, row, 'Initial')
    }
  })
}
