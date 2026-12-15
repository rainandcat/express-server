import { isDeepStrictEqual } from 'node:util'
import {
  Prisma,
  PrismaClient,
  type Setting,
  type SettingType,
  type SettingAction,
} from '@prisma/client'
import type { JsonValue, TypedSettingInput } from '@config-manager/contracts'
import { parsePath } from './legacyData'
import { ResourceError } from './resourceError'
import { jsonInput, recordChange } from './history'

function isJson(value: unknown): value is JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean')
    return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(isJson)
  return (
    !!value && typeof value === 'object' && Object.values(value).every(isJson)
  )
}

export function settingInput(input: unknown): TypedSettingInput {
  const { key, type, value } = Object(input)
  parsePath(key)
  if (
    !(
      (type === 'String' && typeof value === 'string') ||
      (type === 'Number' &&
        typeof value === 'number' &&
        Number.isFinite(value)) ||
      (type === 'Boolean' && typeof value === 'boolean') ||
      (type === 'JSON' && isJson(value))
    )
  )
    throw new ResourceError(400, 'Value does not match the selected type.')
  return { key, type, value }
}

export function versionInput(input: unknown) {
  if (
    typeof input !== 'number' ||
    !Number.isInteger(input) ||
    input < 1 ||
    input > 2147483647
  ) {
    throw new ResourceError(400, 'A positive version is required.')
  }
  return input
}

const conflict = () =>
  new ResourceError(
    409,
    'This setting changed. Reload its version and try again.'
  )
export const publicSetting = ({ key, type, value, version }: Setting) => ({
  key,
  type,
  value,
  version,
})

function active(row: Setting | null): row is Setting & { deleted: false } {
  return !!row && !row.deleted
}

export function createSettings(
  client: PrismaClient,
  environmentId: string,
  actorId?: string
) {
  const byKey = (key: string) => ({ environmentId_key: { environmentId, key } })

  async function transact<T>(
    change: (tx: Prisma.TransactionClient) => Promise<T>
  ) {
    return client.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          { id: string }[]
        >`SELECT "id" FROM "Environment" WHERE "id" = ${environmentId} FOR UPDATE`
        if (!rows.length) throw new ResourceError(404, 'Environment not found.')
        return change(tx)
      },
      { timeout: 15000 }
    )
  }

  async function write(
    tx: Prisma.TransactionClient,
    input: TypedSettingInput,
    previous: Setting | null,
    action: SettingAction,
    deleted = false
  ) {
    if (
      action !== 'Restore' &&
      active(previous) &&
      previous.type === input.type &&
      isDeepStrictEqual(previous.value, input.value)
    )
      return previous
    const columns = {
      type: input.type as SettingType,
      value: jsonInput(input.value),
      displayValue:
        typeof input.value === 'string'
          ? input.value
          : JSON.stringify(input.value),
      version: (previous?.version ?? 0) + 1,
      deleted,
    }
    const updated = await tx.setting.upsert({
      where: byKey(input.key),
      create: { ...columns, environmentId, key: input.key },
      update: columns,
    })
    await recordChange(tx, updated, action, actorId)
    return updated
  }

  async function list(search = '', value = '', page = 1, size = 25) {
    const where: Prisma.SettingWhereInput = { environmentId, deleted: false }
    if (search) where.key = { contains: search, mode: 'insensitive' }
    if (value) where.displayValue = { contains: value }
    const [rows, total] = await client.$transaction(
      [
        client.setting.findMany({
          where,
          orderBy: { key: 'asc' },
          skip: (page - 1) * size,
          take: size,
        }),
        client.setting.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' }
    )
    return { rows: rows.map(publicSetting), total, page, size }
  }

  async function get(key: string) {
    const row = await client.setting.findUnique({ where: byKey(key) })
    if (!active(row)) throw new ResourceError(404, 'Setting not found.')
    return publicSetting(row)
  }

  async function create(input: TypedSettingInput) {
    return transact(async (tx) => {
      const previous = await tx.setting.findUnique({ where: byKey(input.key) })
      if (active(previous)) throw new ResourceError(409, 'Key already exists.')
      return publicSetting(await write(tx, input, previous, 'Create'))
    })
  }

  async function update(input: TypedSettingInput, expected: number) {
    return transact(async (tx) => {
      const previous = await tx.setting.findUnique({ where: byKey(input.key) })
      if (!active(previous)) {
        if (previous) throw conflict()
        throw new ResourceError(404, 'Setting not found.')
      }
      if (previous.version !== expected) throw conflict()
      return publicSetting(await write(tx, input, previous, 'Update'))
    })
  }

  async function remove(key: string, expected: number) {
    await transact(async (tx) => {
      const previous = await tx.setting.findUnique({ where: byKey(key) })
      if (!previous) throw new ResourceError(404, 'Setting not found.')
      if (previous.deleted || previous.version !== expected) throw conflict()
      const deleted = await tx.setting.update({
        where: byKey(key),
        data: { deleted: true, version: { increment: 1 } },
      })
      await recordChange(tx, deleted, 'Delete', actorId)
    })
  }

  async function restore(key: string, version: number, targetVersion: number) {
    return transact(async (tx) => {
      const previous = await tx.setting.findUnique({ where: byKey(key) })
      if (!previous) throw new ResourceError(404, 'Setting not found.')
      if (previous.version !== version) throw conflict()
      const target = await tx.settingRevision.findUnique({
        where: {
          environmentId_key_version: {
            environmentId,
            key,
            version: targetVersion,
          },
        },
      })
      if (!target) throw new ResourceError(404, 'Version not found.')
      if (targetVersion === version) return publicSetting(previous)
      return publicSetting(
        await write(
          tx,
          settingInput(target),
          previous,
          'Restore',
          target.deleted
        )
      )
    })
  }

  async function exportAll() {
    const rows = await client.setting.findMany({
      where: { environmentId, deleted: false },
      orderBy: { key: 'asc' },
    })
    return {
      format: 1,
      settings: rows.map(({ key, type, value }) => ({ key, type, value })),
    }
  }

  async function batch(input: unknown, preview: boolean) {
    const { format, settings } = Object(input)
    if (format !== 1 || !Array.isArray(settings) || settings.length > 1000) {
      throw new ResourceError(400, 'Use format 1 and up to 1000 settings.')
    }
    return transact(async (tx) => {
      const errors: Array<{ row: number; message: string }> = []
      const operations: Array<{
        item: TypedSettingInput
        previous: Setting | null
      }> = []
      const seen = new Set<string>()
      for (const [index, raw] of settings.entries()) {
        try {
          const item = settingInput(raw)
          if (seen.has(item.key))
            throw new ResourceError(400, 'Duplicate key in this batch.')
          seen.add(item.key)
          const previous = await tx.setting.findUnique({
            where: byKey(item.key),
          })
          if (
            active(previous) &&
            (typeof raw.version !== 'number' ||
              raw.version !== previous.version)
          ) {
            throw new ResourceError(
              409,
              'Existing key requires its current version.'
            )
          }
          if (!active(previous) && raw.version !== undefined) throw conflict()
          operations.push({ item, previous })
        } catch (issue) {
          if (!(issue instanceof ResourceError)) throw issue
          errors.push({ row: index + 1, message: issue.message })
        }
      }
      if (!preview && !errors.length) {
        for (const { item, previous } of operations)
          await write(tx, item, previous, 'Import')
      }
      return { errors, count: errors.length ? 0 : operations.length }
    })
  }

  return { list, get, create, update, remove, restore, exportAll, batch }
}
