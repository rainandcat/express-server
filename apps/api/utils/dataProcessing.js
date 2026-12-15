class ResourceError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function flatten(data, path = '') {
  if (Array.isArray(data)) {
    return data.flatMap((item, i) => flatten(item, path + '[' + i + ']'))
  }
  if (data && typeof data === 'object') {
    return Object.entries(data).flatMap(([name, item]) =>
      flatten(item, path ? path + '.' + name : name)
    )
  }
  return [{ key: path, value: data }]
}

function parsePath(key) {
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
  const parts = key.match(/[\w-]+|\[\d+\]/g)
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

function mutate(data, method, key, value) {
  const parts = parsePath(key)
  if (
    method !== 'DELETE' &&
    typeof value !== 'string' &&
    !Number.isFinite(value)
  ) {
    throw new ResourceError(400, 'Value must be a string or finite number.')
  }

  let parent = data
  for (const [i, part] of parts.entries()) {
    const array = Array.isArray(parent)
    if (
      !parent ||
      typeof parent !== 'object' ||
      array !== (typeof part === 'number')
    ) {
      throw new ResourceError(400, 'Path does not match the data structure.')
    }
    const exists = Object.hasOwn(parent, part)
    if (i < parts.length - 1) {
      if (!exists) throw new ResourceError(404, 'Parent path does not exist.')
      parent = parent[part]
      continue
    }

    if (method === 'POST') {
      if (exists) throw new ResourceError(409, 'Key already exists.')
      if (array && part !== parent.length)
        throw new ResourceError(400, 'Use the next array index.')
    } else {
      if (!exists) throw new ResourceError(404, 'Key does not exist.')
      if (parent[part] && typeof parent[part] === 'object') {
        throw new ResourceError(409, 'Only individual values can be changed.')
      }
    }
    if (method !== 'DELETE') parent[part] = value
    else if (array) parent.splice(part, 1)
    else delete parent[part]
  }
}

module.exports = { flatten, mutate, ResourceError }
