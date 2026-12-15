import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import type { TypedSetting } from '@config-manager/contracts'
import { deleteResource, getResources, requestError } from '.'

export const useResources = defineStore('resources', () => {
  const rows = shallowRef<TypedSetting[]>([])
  const loading = ref(false)
  const error = ref('')
  const total = ref(0)
  const page = ref(1)
  let latestRequest = 0

  function clear() {
    latestRequest++
    rows.value = []
    total.value = 0
    error.value = ''
    loading.value = false
  }

  async function load(key = '', value = '', requestedPage = 1) {
    const request = ++latestRequest
    loading.value = true
    error.value = ''
    try {
      const data = await getResources(key, value, requestedPage)
      if (request === latestRequest) {
        rows.value = data.rows
        page.value = data.page
        total.value = data.total
      }
    } catch (issue) {
      if (request === latestRequest) {
        rows.value = []
        total.value = 0
        error.value = requestError(issue, 'Could not load resources.')
      }
    } finally {
      if (request === latestRequest) loading.value = false
    }
  }

  async function remove(row: TypedSetting, key: string, value: string) {
    await deleteResource(row.key, row.version)
    await load(key, value)
  }

  return { rows, loading, error, total, page, clear, load, remove }
})
