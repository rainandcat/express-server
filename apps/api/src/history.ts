import {
  Prisma,
  type PrismaClient,
  type Setting,
  type SettingAction,
} from '@prisma/client'
import { ResourceError } from './resourceError'

export function jsonInput(value: Prisma.JsonValue) {
  return value === null ? Prisma.JsonNull : value
}

export async function recordChange(
  tx: Prisma.TransactionClient,
  row: Setting,
  action: SettingAction,
  actorId?: string
) {
  const base = {
    environmentId: row.environmentId,
    key: row.key,
    version: row.version,
    action,
    actorId,
  }
  await tx.settingRevision.create({
    data: {
      ...base,
      type: row.type,
      value: jsonInput(row.value),
      deleted: row.deleted,
    },
  })
  await tx.auditEvent.create({ data: base })
}

export async function readHistory(
  client: PrismaClient,
  environmentId: string,
  key: string
) {
  const rows = await client.settingRevision.findMany({
    where: { environmentId, key },
    orderBy: { version: 'desc' },
    select: {
      key: true,
      version: true,
      type: true,
      value: true,
      deleted: true,
      action: true,
      createdAt: true,
      actor: { select: { email: true } },
    },
  })
  return rows.map(({ actor, ...row }) => ({
    ...row,
    actor: actor?.email ?? null,
  }))
}

const actions = [
  'Initial',
  'Create',
  'Update',
  'Delete',
  'Import',
  'Restore',
] as const
function date(value: unknown) {
  if (value === undefined || value === '') return
  if (typeof value !== 'string')
    throw new ResourceError(400, 'Invalid timestamp.')
  const parsed = new Date(value)
  if (!Number.isFinite(parsed.getTime()))
    throw new ResourceError(400, 'Invalid timestamp.')
  return parsed
}

export async function readAudit(
  client: PrismaClient,
  environmentId: string,
  filters: {
    action?: unknown
    actor?: unknown
    since?: unknown
    until?: unknown
  },
  page: number
) {
  const { action, actor } = filters
  if (
    action !== undefined &&
    action !== '' &&
    !actions.includes(action as SettingAction)
  )
    throw new ResourceError(400, 'Invalid action.')
  if (actor !== undefined && (typeof actor !== 'string' || actor.length > 254))
    throw new ResourceError(400, 'Invalid actor.')
  const since = date(filters.since)
  const until = date(filters.until)
  if (since && until && since > until)
    throw new ResourceError(400, 'Invalid date range.')
  const where: Prisma.AuditEventWhereInput = {
    environmentId,
    ...(action ? { action: action as SettingAction } : {}),
    ...(actor
      ? { actor: { email: { contains: actor as string, mode: 'insensitive' } } }
      : {}),
    ...(since || until ? { createdAt: { gte: since, lte: until } } : {}),
  }
  const [rows, total] = await client.$transaction(
    [
      client.auditEvent.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * 25,
        take: 25,
        select: {
          id: true,
          key: true,
          version: true,
          action: true,
          createdAt: true,
          actor: { select: { email: true } },
        },
      }),
      client.auditEvent.count({ where }),
    ],
    { isolationLevel: 'RepeatableRead' }
  )
  return {
    rows: rows.map(({ actor, ...row }) => ({
      ...row,
      actor: actor?.email ?? null,
    })),
    total,
    page,
    size: 25,
  }
}
