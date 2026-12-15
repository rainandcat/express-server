import { flatten, mutate, type UpdateMethod } from './legacyData'
import type { Repository } from './repository'

export function createResourceService(repository: Repository) {
  return {
    async list() {
      return flatten(await repository.read())
    },
    change(method: UpdateMethod, key: unknown, value: unknown) {
      return repository.change((data) => mutate(data, method, key, value))
    },
  }
}
