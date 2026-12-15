<script setup lang="ts">
import { ref, watch } from 'vue'
import type { AuditPage } from '@config-manager/contracts'
import { api } from '@/auth'
import { requestError } from '@/resource'
import { useScope } from '@/scope'

const scope = useScope()
const actor = ref('')
const action = ref('')
const since = ref('')
const until = ref('')
const data = ref<AuditPage>({ rows: [], total: 0, page: 1, size: 25 })
const loading = ref(false)
const error = ref('')
let requestId = 0
const actions = ['Initial', 'Create', 'Update', 'Delete', 'Import', 'Restore']

async function load(page = 1) {
  const request = ++requestId
  loading.value = false
  error.value = ''
  data.value = { rows: [], total: 0, page, size: 25 }
  if (!scope.environmentUrl || scope.role !== 'Admin') return
  loading.value = true
  try {
    const result = await api.get<AuditPage>(scope.environmentUrl + '/audit', {
      params: {
        actor: actor.value,
        action: action.value,
        page,
        since: since.value ? new Date(since.value).toISOString() : undefined,
        until: until.value ? new Date(until.value).toISOString() : undefined,
      },
    })
    if (request === requestId) data.value = result.data
  } catch (issue) {
    if (request === requestId)
      error.value = requestError(issue, 'Could not load audit events.')
  } finally {
    if (request === requestId) loading.value = false
  }
}

watch(
  () => scope.environmentUrl,
  () => load(),
  { immediate: true }
)
</script>

<template>
  <main class="mx-auto max-w-screen-lg p-6">
    <h1 class="mb-4 text-xl font-semibold">Audit log</h1>
    <form class="mb-5 flex flex-wrap items-end gap-3" @submit.prevent="load()">
      <label>Actor <el-input v-model="actor" /></label>
      <label
        >Action
        <select v-model="action" aria-label="Action">
          <option value="">All</option>
          <option v-for="entry in actions" :key="entry">{{ entry }}</option>
        </select></label
      >
      <label>From <input v-model="since" type="datetime-local" /></label>
      <label>To <input v-model="until" type="datetime-local" /></label>
      <el-button native-type="submit">Filter audit</el-button>
    </form>
    <p v-if="loading" role="status">Loading audit events…</p>
    <div v-else-if="error" role="alert">
      {{ error }} <el-button @click="load()">Retry</el-button>
    </div>
    <p v-else-if="!data.rows.length" role="status">No audit events found.</p>
    <ol v-else class="grid gap-3">
      <li
        v-for="event in data.rows"
        :key="event.id"
        class="rounded bg-white p-3"
      >
        <strong
          >{{ event.action }} · {{ event.key }} · V{{ event.version }}</strong
        >
        <p>
          {{ event.actor || 'System' }} ·
          <time :datetime="event.createdAt">{{
            new Date(event.createdAt).toLocaleString()
          }}</time>
        </p>
      </li>
    </ol>
    <nav
      v-if="data.total > data.size"
      aria-label="Audit pages"
      class="mt-4 flex gap-3"
    >
      <el-button :disabled="data.page <= 1" @click="load(data.page - 1)"
        >Previous</el-button
      >
      <el-button
        :disabled="data.page * data.size >= data.total"
        @click="load(data.page + 1)"
        >Next</el-button
      >
    </nav>
  </main>
</template>
