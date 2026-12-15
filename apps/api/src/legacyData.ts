import type { Prisma } from '@prisma/client'
import type { Resource } from '@config-manager/contracts'
import { ResourceError } from './resourceError'

type Container = Record<string, Prisma.JsonValue> | Prisma.JsonValue[]
export type UpdateMethod = 'POST' | 'PUT' | 'DELETE'

function isContainer(value: Prisma.JsonValue): value is Container {
  return value !== null && typeof value === 'object'
}

export function flatten(data: Prisma.JsonValue, key = ''): Resource[] {
  if (Array.isArray(data)) {
    return data.flatMap((item, index) => flatten(item, key + '[' + index + ']'))
  }
  if (isContainer(data)) {
    return Object.entries(data).flatMap(([name, value]) =>
      flatten(value, key ? key + '.' + name : name)
    )
  }
  if (
    typeof data === 'string' ||
    (typeof data === 'number' && Number.isFinite(data))
  )
    return [{ key, value: data }]
  throw new ResourceError(400, 'Value must be a string or finite number.')
}

export function parsePath(key: unknown): (string | number)[] {
  if (
    typeof key !== 'string' ||
    key.length > 256 ||
    !/^[\w-]+(?:\.[\w-]+|\[(?:0|[1-9]\d*)\])*$/.test(key)
  ) {
    throw new ResourceError(
      400,
      'Invalid key. Use a path like messages.welcome or menu.page[0].'
    )
  }
  const parts = key.match(/[\w-]+|\[\d+\]/g) ?? []
  if (
    parts.some((part) =>
      ['__proto__', 'prototype', 'constructor'].includes(part)
    )
  ) {
    throw new ResourceError(400, 'Reserved key.')
  }
  return parts.map((part) =>
    part.startsWith('[') ? Number(part.slice(1, -1)) : part
  )
}

export function validateDocument(data: Prisma.JsonValue): Prisma.JsonObject {
  if (!isContainer(data) || Array.isArray(data))
    throw new ResourceError(400, 'Expected a JSON object.')
  function walk(value: Prisma.JsonValue, path: string) {
    parsePath(path)
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, path + '[' + index + ']'))
    } else if (isContainer(value)) {
      for (const [key, item] of Object.entries(value)) {
        if (!/^[\w-]+$/.test(key))
          throw new ResourceError(400, 'Invalid object key.')
        walk(item, path + '.' + key)
      }
    } else {
      flatten(value, path)
    }
  }
  for (const [key, value] of Object.entries(data)) {
    if (!/^[\w-]+$/.test(key))
      throw new ResourceError(400, 'Invalid object key.')
    walk(value, key)
  }
  return data
}

export function mutate(
  data: Prisma.JsonValue,
  method: UpdateMethod,
  key: unknown,
  value: unknown
): Prisma.InputJsonValue {
  const parts = parsePath(key)
  if (
    method !== 'DELETE' &&
    typeof value !== 'string' &&
    !(typeof value === 'number' && Number.isFinite(value))
  ) {
    throw new ResourceError(400, 'Value must be a string or finite number.')
  }

  let parent = data
  for (const [index, part] of parts.entries()) {
    if (
      !isContainer(parent) ||
      Array.isArray(parent) !== (typeof part === 'number')
    ) {
      throw new ResourceError(400, 'Path does not match the data structure.')
    }
    const fields = parent as Record<string | number, Prisma.JsonValue>
    const exists = Object.hasOwn(fields, part)
    if (index < parts.length - 1) {
      if (!exists) throw new ResourceError(404, 'Parent path does not exist.')
      parent = fields[part]
      continue
    }
    if (method === 'POST') {
      if (exists) throw new ResourceError(409, 'Key already exists.')
      if (Array.isArray(parent) && part !== parent.length)
        throw new ResourceError(400, 'Use the next array index.')
    } else {
      if (!exists) throw new ResourceError(404, 'Key does not exist.')
      if (isContainer(fields[part]))
        throw new ResourceError(409, 'Only individual values can be changed.')
    }
    if (method !== 'DELETE') fields[part] = value as string | number
    else if (Array.isArray(parent)) parent.splice(Number(part), 1)
    else delete fields[part]
  }
  return data as Prisma.InputJsonValue
}
