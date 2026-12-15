const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')

function createStore(file) {
  const read = async () => JSON.parse(await fs.readFile(file, 'utf8'))
  let pending = Promise.resolve()

  function change(apply) {
    // Serialize the whole read-modify-write operation within this process.
    const task = pending.then(async () => {
      const data = await read()
      apply(data)
      const temp = file + '.' + randomUUID() + '.tmp'
      try {
        await fs.writeFile(temp, JSON.stringify(data, null, 2) + '\n', {
          flag: 'wx',
        })
        await fs.rename(temp, file)
      } catch (error) {
        await fs.rm(temp, { force: true }).catch(() => {})
        throw error
      }
    })
    pending = task.catch(() => {}) // A failed request must not block later changes.
    return task
  }

  return { read, change }
}

module.exports = { createStore }
