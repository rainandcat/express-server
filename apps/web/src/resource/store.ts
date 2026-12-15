import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Resource } from '@config-manager/contracts'
import { deleteResource, getResources, requestError } from '.'

export const useResources = defineStore('resources', () => {
  const rows = ref<Resource[]>([])
  const loading = ref(false)
  const error = ref('')
  let latestRequest = 0

  async function load() {
    const request = ++latestRequest
    loading.value = true
    error.value = ''
    try {
      const data = await getResources()
      if (request === latestRequest) rows.value = data
    } catch (issue) {
      if (request === latestRequest) {
        rows.value = []
        error.value = requestError(issue, 'Could not load resources.')
      }
    } finally {
      if (request === latestRequest) loading.value = false
    }
  }

  async function remove(key: string) {
    await deleteResource(key)
    await load()
  }

  return { rows, loading, error, load, remove }
})
