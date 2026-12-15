<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { isAxiosError } from 'axios'
import { useRoute, useRouter } from 'vue-router'
import type { SettingRevision } from '@config-manager/contracts'
import { api } from '@/auth'
import { displayValue, requestError } from '@/resource'
import { utcTime } from '@/resource/time'
import { useScope } from '@/scope'
import VersionDiff from '@/components/VersionDiff.vue'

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
const restoreConflict = ref(false)
const open = ref(false)
const restoring = ref(false)
const restored = ref(false)
let requestId = 0
const url = computed(
  () => scope.environmentUrl + '/settings/' + encodeURIComponent(key.value)
)
const auditBack = computed(() => {
  const { project, environment, page, action, actor, since, until } =
    route.query
  return {
    name: 'audit',
    query: { project, environment, page, action, actor, since, until },
  }
})

async function load(focusVersion = Number(route.query.version)) {
  const request = ++requestId
  revisions.value = []
  error.value = ''
  restored.value = false
  loading.value = false
  if (!key.value || !scope.environmentUrl) return
  loading.value = true
  try {
    const { data } = await api.get<SettingRevision[]>(url.value + '/history')
    if (request !== requestId) return
    revisions.value = data
    const index = data.findIndex((row) => row.version === focusVersion)
    const selected = index >= 0 ? index : 0
    earlier.value = data[selected + 1]?.version ?? data[selected]?.version ?? 0
    later.value = data[selected]?.version ?? 0
  } catch (issue) {
    if (request === requestId)
      error.value = requestError(issue, 'Could not load version history.')
  } finally {
    if (request === requestId) loading.value = false
  }
}

watch(
  [
    () => route.query.key,
    () => route.query.version,
    () => scope.environmentUrl,
  ],
  () => {
    key.value = typeof route.query.key === 'string' ? route.query.key : ''
    open.value = false
    void load()
  },
  { immediate: true }
)

function search() {
  if (key.value === route.query.key) return load()
  return router.replace({
    name: 'history',
    query: { ...route.query, key: key.value, version: undefined },
  })
}

function openRestore() {
  restoreError.value = ''
  restoreConflict.value = false
  open.value = true
}

function snapshot(row: SettingRevision | undefined) {
  if (!row) return 'No version selected'
  return row.deleted
    ? 'Deleted'
    : row.type + ': ' + displayValue(row.value, row.type)
}

async function restore() {
  if (
    !before.value ||
    !current.value ||
    restoring.value ||
    restoreConflict.value ||
    scope.role !== 'Admin'
  )
    return
  restoring.value = true
  restoreError.value = ''
  try {
    const { data } = await api.post<{ version: number }>(
      url.value + '/restore',
      { targetVersion: before.value.version, version: current.value.version }
    )
    open.value = false
    await load(data.version)
    restored.value = true
  } catch (issue) {
    restoreError.value = requestError(issue, 'Could not restore version.')
    restoreConflict.value =
      isAxiosError(issue) && issue.response?.status === 409
  } finally {
    restoring.value = false
  }
}

async function reloadAfterConflict() {
  open.value = false
  await load()
}
</script>

<template>
  <main class="page">
    <div class="page-heading">
      <div>
        <h1>Version history</h1>
        <p>Compare saved snapshots and review the effect of a restore.</p>
      </div>
      <router-link
        v-if="route.query.fromAudit === '1' && scope.role === 'Admin'"
        class="outline-link"
        :to="auditBack"
        >Back to audit</router-link
      >
    </div>
    <section class="panel">
      <form class="actions" @submit.prevent="search">
        <el-input
          v-model="key"
          aria-label="History key"
          class="!w-auto !max-w-full"
          required
        />
        <el-button native-type="submit">Load history</el-button>
      </form>
      <p v-if="loading" class="mt-3" role="status">Loading history…</p>
      <div v-else-if="error" class="feedback error mt-3" role="alert">
        {{ error }} <el-button @click="load()">Retry</el-button>
      </div>
      <p v-else-if="!revisions.length" class="muted mt-3" role="status">
        No versions found.
      </p>
      <div v-else class="actions mt-3">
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
          </select></label
        >
        <label
          >Later version
          <select v-model.number="later" aria-label="Later version">
            <option
              v-for="row in revisions"
              :key="row.version"
              :value="row.version"
            >
              V{{ row.version }}
            </option>
          </select></label
        >
      </div>
    </section>
    <template v-if="revisions.length">
      <VersionDiff :before="before" :after="after" />
      <div class="actions mb-4">
        <el-button
          v-if="scope.role === 'Admin'"
          type="primary"
          :disabled="!before || before.version === current?.version"
          @click="openRestore"
          >Restore earlier version</el-button
        >
        <p v-if="restored" class="feedback" role="status">Version restored.</p>
      </div>
      <section class="panel" aria-label="Saved versions">
        <h2>Saved versions</h2>
        <ol class="timeline">
          <li v-for="row in revisions" :key="row.version">
            <strong class="mono">V{{ row.version }}</strong> ·
            {{ row.action }} · {{ row.type }}
            <p>
              {{ row.actor || 'System' }} ·
              <time :datetime="row.createdAt">{{
                utcTime(row.createdAt)
              }}</time>
            </p>
          </li>
        </ol>
      </section>
    </template>
    <el-dialog
      v-model="open"
      title="Confirm restore"
      :close-on-press-escape="!restoring"
      :close-on-click-modal="!restoring"
    >
      <p class="risk-notice">
        {{ scope.project?.name }} /
        <strong>{{ scope.environment?.name }}</strong> /
        <span class="mono">{{ key }}</span>
      </p>
      <div class="mt-3">
        <p>
          <strong>Current V{{ current?.version }}</strong> ·
          <span class="mono">{{ snapshot(current) }}</span>
        </p>
        <p>
          <strong>Restore V{{ before?.version }}</strong> ·
          <span class="mono">{{ snapshot(before) }}</span>
        </p>
      </div>
      <p class="muted mt-3">
        This creates a new version and preserves the existing history.
      </p>
      <p v-if="restoreError" class="feedback error mt-3" role="alert">
        {{ restoreError }}
      </p>
      <template #footer>
        <el-button :disabled="restoring" @click="open = false"
          >Cancel</el-button
        >
        <el-button v-if="restoreConflict" @click="reloadAfterConflict"
          >Reload versions</el-button
        >
        <el-button v-else type="primary" :loading="restoring" @click="restore"
          >Confirm restore</el-button
        >
      </template>
    </el-dialog>
  </main>
</template>
