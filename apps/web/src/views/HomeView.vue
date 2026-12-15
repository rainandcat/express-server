<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { TypedSetting } from '@config-manager/contracts'
import { displayValue, exportResources, requestError } from '@/resource'
import { useResources } from '@/resource/store'
import { useScope } from '@/scope'

const router = useRouter()
const route = useRoute()
const scope = useScope()
const store = useResources()
const keyFilter = ref('')
const valueFilter = ref('')
const selected = shallowRef<TypedSetting>()
const deleting = ref(false)
const deleteError = ref('')
const exportError = ref('')
const pages = computed(() => Math.ceil(store.total / 25))
const deleteOpen = computed({
  get: () => !!selected.value,
  set: (open) => {
    if (!open && !deleting.value) selected.value = undefined
  },
})

function load(page = 1) {
  if (scope.environmentUrl)
    return store.load(keyFilter.value, valueFilter.value, page)
}

watch(
  () => scope.environmentUrl,
  () => {
    selected.value = undefined
    store.clear()
    void load()
  },
  { immediate: true }
)
watch([keyFilter, valueFilter], () => load())

function askDelete(row: TypedSetting) {
  deleteError.value = ''
  selected.value = row
}

async function remove() {
  if (!selected.value || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await store.remove(selected.value, keyFilter.value, valueFilter.value)
    selected.value = undefined
  } catch (issue) {
    deleteError.value = requestError(issue, 'Delete failed.')
  } finally {
    deleting.value = false
  }
}

async function download() {
  exportError.value = ''
  try {
    await exportResources()
  } catch (issue) {
    exportError.value = requestError(issue, 'Export failed.')
  }
}
</script>

<template>
  <main class="mx-auto max-w-screen-xl p-6">
    <p v-if="route.query.denied === '1'" role="alert">
      You do not have permission to open that page.
    </p>
    <h1 class="mb-4 text-xl font-semibold">
      Configuration · {{ store.total }} {{ store.total === 1 ? 'key' : 'keys' }}
    </h1>
    <p v-if="!scope.environmentUrl" role="status">
      Select an environment to view settings.
    </p>
    <template v-else>
      <div class="mb-4 flex flex-wrap gap-3">
        <el-input
          v-model="keyFilter"
          aria-label="Filter by key"
          placeholder="Please enter key"
          class="!w-auto"
        />
        <el-input
          v-model="valueFilter"
          aria-label="Filter by value"
          placeholder="Please enter value"
          class="!w-auto"
        />
        <router-link v-if="scope.canWrite" to="/import">Import</router-link>
        <el-button v-if="scope.canWrite" @click="download"
          >Export JSON</el-button
        >
      </div>
      <p v-if="exportError" role="alert">{{ exportError }}</p>
      <p v-if="store.loading" role="status">Loading resources…</p>
      <div v-else-if="store.error" role="alert">
        <p>{{ store.error }}</p>
        <el-button @click="load()">Retry</el-button>
      </div>
      <p v-else-if="!store.rows.length" role="status">No resources found.</p>
      <div v-else class="overflow-auto">
        <table
          role="table"
          class="settings-table w-full table-auto bg-white text-left"
        >
          <thead class="bg-tableColor text-white">
            <tr role="row">
              <th scope="col" class="p-3">Key</th>
              <th scope="col" class="p-3">Value</th>
              <th scope="col" class="p-3">Type</th>
              <th scope="col" class="p-3">Version</th>
              <th scope="col" class="p-3">Operations</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in store.rows"
              :key="row.key"
              role="row"
              class="border-b"
            >
              <td role="cell" class="break-all p-3">{{ row.key }}</td>
              <td role="cell" class="break-all p-3">
                {{ displayValue(row.value, row.type) }}
              </td>
              <td role="cell" class="p-3">{{ row.type }}</td>
              <td role="cell" class="p-3">{{ row.version }}</td>
              <td role="cell" class="whitespace-nowrap p-3">
                <el-button
                  v-if="scope.canWrite"
                  link
                  type="primary"
                  @click="
                    router.push({ name: 'edit', query: { key: row.key } })
                  "
                  >Edit</el-button
                >
                <el-button
                  v-if="scope.canWrite"
                  link
                  type="danger"
                  @click="askDelete(row)"
                  >Delete</el-button
                >
                <router-link
                  class="ml-3"
                  :aria-label="'History for ' + row.key"
                  :to="{ name: 'history', query: { key: row.key } }"
                  >History</router-link
                >
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <nav
        v-if="pages > 1"
        aria-label="Settings pages"
        class="mt-4 flex items-center gap-3"
      >
        <el-button
          :disabled="store.loading || store.page <= 1"
          @click="load(store.page - 1)"
          >Previous</el-button
        >
        <span>Page {{ store.page }} of {{ pages }}</span>
        <el-button
          :disabled="store.loading || store.page >= pages"
          @click="load(store.page + 1)"
          >Next</el-button
        >
      </nav>
    </template>
    <el-dialog
      v-model="deleteOpen"
      :title="'Delete ' + selected?.key + '?'"
      :close-on-click-modal="!deleting"
      :close-on-press-escape="!deleting"
    >
      <p v-if="deleteError" role="alert">{{ deleteError }}</p>
      <template #footer>
        <el-button :disabled="deleting" @click="deleteOpen = false"
          >Cancel</el-button
        >
        <el-button type="danger" :loading="deleting" @click="remove"
          >Confirm</el-button
        >
      </template>
    </el-dialog>
  </main>
</template>
