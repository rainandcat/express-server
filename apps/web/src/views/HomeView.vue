<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/auth'
import { requestError } from '@/resource'
import { useResources } from '@/resource/store'

const router = useRouter()
const route = useRoute()
const auth = useAuth()
const canEdit = computed(
  () => auth.user?.role === 'Editor' || auth.user?.role === 'Admin'
)
const store = useResources()
const keyFilter = ref('')
const valueFilter = ref('')
const deleteKey = ref<string>()
const deleting = ref(false)
const deleteError = ref('')

const rows = computed(() =>
  store.rows.filter(
    ({ key, value }) =>
      key.toLowerCase().includes(keyFilter.value.toLowerCase()) &&
      String(value).includes(valueFilter.value)
  )
)
const deleteOpen = computed({
  get: () => deleteKey.value !== undefined,
  set: (open) => {
    if (!open && !deleting.value) deleteKey.value = undefined
  },
})

onMounted(store.load)

function confirmDelete(key: string) {
  deleteError.value = ''
  deleteKey.value = key
}

async function remove() {
  if (deleteKey.value === undefined || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await store.remove(deleteKey.value)
    deleteKey.value = undefined
  } catch (issue) {
    deleteError.value = requestError(issue, 'Delete failed.')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-screen-xl p-6">
    <p v-if="route.query.denied === '1'" role="alert">
      You do not have permission to open that page.
    </p>
    <h1 class="mb-4 text-xl font-semibold">
      Configuration · {{ rows.length }} keys
    </h1>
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
    </div>
    <p v-if="store.loading" role="status">Loading resources…</p>
    <div v-else-if="store.error" role="alert">
      <p>{{ store.error }}</p>
      <el-button @click="store.load">Retry</el-button>
    </div>
    <p v-else-if="!rows.length" role="status">No resources found.</p>
    <table v-else class="w-full table-auto bg-white text-left">
      <thead class="bg-tableColor text-white">
        <tr>
          <th scope="col" class="p-3">Key</th>
          <th scope="col" class="p-3">Value</th>
          <th v-if="canEdit" scope="col" class="p-3">Operations</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key" class="border-b">
          <td class="break-all p-3">{{ row.key }}</td>
          <td class="break-all p-3">{{ row.value }}</td>
          <td v-if="canEdit" class="whitespace-nowrap p-3">
            <el-button
              link
              type="primary"
              @click="router.push({ name: 'edit', query: { key: row.key } })"
              >Edit</el-button
            >
            <el-button link type="danger" @click="confirmDelete(row.key)"
              >Delete</el-button
            >
          </td>
        </tr>
      </tbody>
    </table>
    <el-dialog
      v-model="deleteOpen"
      :title="'Delete ' + deleteKey + '?'"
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
