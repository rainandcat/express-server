<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { SettingRevision } from '@config-manager/contracts'
import { api } from '@/auth'
import { displayValue, requestError } from '@/resource'
import { useScope } from '@/scope'

const scope = useScope()
const route = useRoute()
const router = useRouter()
const key = ref('')
const revisions = shallowRef<SettingRevision[]>([])
const current = computed(() => revisions.value[0])
const earlier = ref(0)
const later = ref(0)
const before = computed(() =>
  revisions.value.find((row) => row.version === earlier.value)
)
const after = computed(() =>
  revisions.value.find((row) => row.version === later.value)
)
const loading = ref(false)
const error = ref('')
const restoreError = ref('')
const open = ref(false)
const restoring = ref(false)
const restored = ref(false)
let requestId = 0
const url = computed(
  () => scope.environmentUrl + '/settings/' + encodeURIComponent(key.value)
)

async function load() {
  const request = ++requestId
  revisions.value = []
  error.value = ''
  restored.value = false
  if (!key.value || !scope.environmentUrl) return
  loading.value = true
  try {
    const { data } = await api.get<SettingRevision[]>(url.value + '/history')
    if (request !== requestId) return
    revisions.value = data
    earlier.value = data[1]?.version ?? data[0]?.version ?? 0
    later.value = data[0]?.version ?? 0
  } catch (issue) {
    if (request === requestId)
      error.value = requestError(issue, 'Could not load version history.')
  } finally {
    if (request === requestId) loading.value = false
  }
}

watch(
  [() => route.query.key, () => scope.environmentUrl],
  () => {
    key.value = typeof route.query.key === 'string' ? route.query.key : ''
    open.value = false
    void load()
  },
  { immediate: true }
)

function search() {
  if (key.value === route.query.key) return load()
  return router.replace({ name: 'history', query: { key: key.value } })
}

function openRestore() {
  restoreError.value = ''
  open.value = true
}

function snapshot(row: SettingRevision | undefined) {
  if (!row) return 'No version selected'
  return row.deleted
    ? 'Deleted'
    : row.type + ': ' + displayValue(row.value, row.type)
}

async function restore() {
  if (!before.value || !current.value || restoring.value) return
  restoring.value = true
  restoreError.value = ''
  try {
    await api.post(url.value + '/restore', {
      targetVersion: before.value.version,
      version: current.value.version,
    })
    open.value = false
    await load()
    restored.value = true
  } catch (issue) {
    restoreError.value = requestError(issue, 'Could not restore version.')
  } finally {
    restoring.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-screen-lg p-6">
    <h1 class="mb-4 text-xl font-semibold">Version history</h1>
    <form class="mb-4 flex gap-3" @submit.prevent="search">
      <el-input v-model="key" aria-label="History key" required />
      <el-button native-type="submit">Load history</el-button>
    </form>
    <p v-if="loading" role="status">Loading history…</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!revisions.length" role="status">No versions found.</p>
    <template v-else>
      <label
        >Earlier version
        <select v-model.number="earlier" aria-label="Earlier version">
          <option
            v-for="row in revisions"
            :key="row.version"
            :value="row.version"
          >
            V{{ row.version }}
          </option>
        </select>
      </label>
      <label class="ml-4"
        >Later version
        <select v-model.number="later" aria-label="Later version">
          <option
            v-for="row in revisions"
            :key="row.version"
            :value="row.version"
          >
            V{{ row.version }}
          </option>
        </select>
      </label>
      <div class="my-5 grid gap-4 sm:grid-cols-2">
        <section class="rounded bg-white p-4" aria-label="Before">
          <h2>Before</h2>
          <pre class="whitespace-pre-wrap break-all">{{
            snapshot(before)
          }}</pre>
        </section>
        <section class="rounded bg-white p-4" aria-label="After">
          <h2>After</h2>
          <pre class="whitespace-pre-wrap break-all">{{ snapshot(after) }}</pre>
        </section>
      </div>
      <el-button
        v-if="scope.role === 'Admin'"
        :disabled="!before || before.version === current?.version"
        @click="openRestore"
        >Restore earlier version</el-button
      >
      <p v-if="restored" role="status">Version restored.</p>
      <ol class="mt-5 grid gap-2">
        <li v-for="row in revisions" :key="row.version">
          V{{ row.version }} · {{ row.action }} · {{ row.actor || 'System' }} ·
          <time :datetime="row.createdAt">{{
            new Date(row.createdAt).toLocaleString()
          }}</time>
        </li>
      </ol>
    </template>
    <el-dialog
      v-model="open"
      title="Confirm restore"
      :close-on-press-escape="!restoring"
      :close-on-click-modal="!restoring"
    >
      <p>Current V{{ current?.version }} · {{ snapshot(current) }}</p>
      <p>Restore V{{ before?.version }} · {{ snapshot(before) }}</p>
      <p v-if="restoreError" role="alert">{{ restoreError }}</p>
      <template #footer>
        <el-button :disabled="restoring" @click="open = false"
          >Cancel</el-button
        >
        <el-button type="primary" :loading="restoring" @click="restore"
          >Confirm restore</el-button
        >
      </template>
    </el-dialog>
  </main>
</template>
