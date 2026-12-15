<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { isAxiosError } from 'axios'
import { useRoute, useRouter } from 'vue-router'
import type { TypedSetting } from '@config-manager/contracts'
import {
  displayValue,
  exportResources,
  getResource,
  parseValue,
  requestError,
  updateResource,
} from '@/resource'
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
const feedback = ref('')
const feedbackError = ref('')
const draft = ref('')
const editing = shallowRef<TypedSetting>()
const latest = shallowRef<TypedSetting>()
const saveError = ref('')
const pending = ref(false)
const conflicted = ref(false)
const input = ref<(HTMLInputElement | HTMLSelectElement)[]>([])
let editTrigger: HTMLElement | undefined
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
    editing.value = undefined
    feedback.value = ''
    feedbackError.value = ''
    store.clear()
    void load()
  },
  { immediate: true }
)
watch([keyFilter, valueFilter], () => load())

function quickEditable(row: TypedSetting) {
  return (
    row.type !== 'JSON' &&
    !(
      typeof row.value === 'string' &&
      (row.value.length > 100 || /[\r\n]/.test(row.value))
    )
  )
}

async function beginEdit(row: TypedSetting, event: Event) {
  editTrigger = event.currentTarget as HTMLElement
  editing.value = row
  draft.value = displayValue(row.value, row.type)
  saveError.value = ''
  feedback.value = ''
  conflicted.value = false
  latest.value = undefined
  await nextTick()
  input.value[0]?.focus()
}

function cancelEdit() {
  if (pending.value) return
  closeEdit()
}

function closeEdit() {
  editing.value = undefined
  void nextTick(() => editTrigger?.focus())
}

async function save() {
  const row = editing.value
  const environment = scope.environmentUrl
  if (!row || !scope.canWrite || pending.value || conflicted.value) return
  saveError.value = ''
  pending.value = true
  try {
    await updateResource(
      row.key,
      { type: row.type, value: parseValue(draft.value, row.type) },
      row.version
    )
    if (scope.environmentUrl !== environment) return
    closeEdit()
    feedback.value = 'Saved ' + row.key + '.'
    await load(store.page)
  } catch (issue) {
    if (scope.environmentUrl !== environment) return
    if (isAxiosError(issue) && issue.response?.status === 409) {
      conflicted.value = true
      saveError.value =
        'This setting changed. Review the current version before retrying.'
      try {
        const current = await getResource(row.key)
        if (editing.value === row && scope.environmentUrl === environment)
          latest.value = current
      } catch (readIssue) {
        if (editing.value === row)
          saveError.value = requestError(
            readIssue,
            'Could not load the current version. Your draft is still here.'
          )
      }
    } else
      saveError.value = requestError(
        issue,
        issue instanceof Error ? issue.message : 'Could not save setting.'
      )
  } finally {
    pending.value = false
  }
}

function useLatest() {
  if (!latest.value || latest.value.type !== editing.value?.type) return
  editing.value = latest.value
  latest.value = undefined
  conflicted.value = false
  saveError.value = ''
}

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

async function copyKey(key: string) {
  feedbackError.value = ''
  try {
    await navigator.clipboard.writeText(key)
    feedback.value = 'Copied ' + key + '.'
  } catch {
    feedbackError.value =
      'Clipboard is unavailable. You can select and copy the key directly.'
  }
}

async function download() {
  feedbackError.value = ''
  try {
    await exportResources()
  } catch (issue) {
    feedbackError.value = requestError(issue, 'Export failed.')
  }
}
</script>

<template>
  <main class="page">
    <p v-if="route.query.denied === '1'" class="feedback error" role="alert">
      You do not have permission to open that page.
    </p>
    <div class="page-heading">
      <div>
        <h1>Configuration</h1>
        <p>
          {{ store.total }} {{ store.total === 1 ? 'key' : 'keys' }} in the
          selected environment
        </p>
      </div>
      <router-link
        v-if="scope.canWrite && scope.environmentUrl"
        class="primary-link"
        to="/create"
        >New setting</router-link
      >
    </div>
    <p v-if="!scope.environmentUrl" class="empty-state" role="status">
      Select an environment to view settings.
    </p>
    <section v-else class="settings-surface" aria-label="Settings list">
      <div class="table-toolbar">
        <div class="actions">
          <label
            >Key<el-input
              v-model="keyFilter"
              aria-label="Filter by key"
              placeholder="Please enter key"
          /></label>
          <label
            >Value<el-input
              v-model="valueFilter"
              aria-label="Filter by value"
              placeholder="Please enter value"
          /></label>
        </div>
        <div v-if="scope.canWrite" class="actions">
          <router-link class="outline-link" to="/import">Import</router-link>
          <button class="quiet-button" type="button" @click="download">
            Export JSON
          </button>
        </div>
      </div>
      <p v-if="feedbackError" class="feedback error m-3" role="alert">
        {{ feedbackError }}
      </p>
      <p v-if="feedback" class="feedback m-3" role="status">{{ feedback }}</p>
      <p
        v-if="store.loading && !store.rows.length"
        class="p-4 muted"
        role="status"
      >
        Loading resources…
      </p>
      <div v-else-if="store.error" class="feedback error m-3" role="alert">
        {{ store.error }} <el-button @click="load()">Retry</el-button>
      </div>
      <p v-else-if="!store.rows.length" class="p-4 muted" role="status">
        {{
          keyFilter || valueFilter
            ? 'No resources found. Try a different search.'
            : 'No resources found.'
        }}
      </p>
      <table
        v-else
        role="table"
        class="settings-table"
        :aria-busy="store.loading"
      >
        <thead>
          <tr role="row">
            <th scope="col">Key</th>
            <th scope="col">Value</th>
            <th scope="col">Type</th>
            <th scope="col">Version</th>
            <th scope="col">Operations</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in store.rows" :key="row.key" role="row">
            <td role="cell" class="mono">{{ row.key }}</td>
            <td role="cell">
              <form
                v-if="editing?.key === row.key"
                class="inline-edit"
                @submit.prevent="save"
                @keydown.esc.prevent="cancelEdit"
              >
                <select
                  v-if="editing.type === 'Boolean'"
                  ref="input"
                  v-model="draft"
                  class="native-input"
                  aria-label="Quick edit value"
                  :disabled="pending"
                >
                  <option>true</option>
                  <option>false</option>
                </select>
                <input
                  v-else
                  ref="input"
                  v-model="draft"
                  class="native-input"
                  aria-label="Quick edit value"
                  :inputmode="editing.type === 'Number' ? 'decimal' : 'text'"
                  :disabled="pending"
                />
                <p v-if="saveError" class="feedback error" role="alert">
                  {{ saveError }}
                </p>
                <div v-if="latest" class="risk-notice">
                  <strong>Current version {{ latest.version }}</strong>
                  <p class="mono">
                    {{ displayValue(latest.value, latest.type) }}
                  </p>
                  <button
                    v-if="latest.type === editing.type"
                    class="quiet-button"
                    type="button"
                    @click="useLatest"
                  >
                    Use this version
                  </button>
                </div>
                <div class="actions">
                  <el-button
                    native-type="submit"
                    type="primary"
                    :loading="pending"
                    :disabled="conflicted"
                    >Save</el-button
                  >
                  <button
                    class="quiet-button"
                    type="button"
                    :disabled="pending"
                    @click="cancelEdit"
                  >
                    Cancel
                  </button>
                </div>
              </form>
              <div v-else class="value-preview mono">
                {{ row.value === '' ? '—' : displayValue(row.value, row.type) }}
              </div>
            </td>
            <td role="cell">
              <span class="type-pill" :data-type="row.type">{{
                row.type
              }}</span>
            </td>
            <td role="cell">
              <span class="version-pill">{{ row.version }}</span>
            </td>
            <td role="cell">
              <div class="actions">
                <button
                  v-if="scope.canWrite && quickEditable(row)"
                  class="quiet-button"
                  type="button"
                  :disabled="!!editing"
                  @click="beginEdit(row, $event)"
                >
                  Quick edit
                </button>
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
                  :aria-label="'History for ' + row.key"
                  :to="{ name: 'history', query: { key: row.key } }"
                  >History</router-link
                >
                <button
                  class="quiet-button copy-key"
                  type="button"
                  @click="copyKey(row.key)"
                >
                  Copy key
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <nav
        v-if="pages > 1"
        aria-label="Settings pages"
        class="pagination actions"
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
    </section>
    <el-dialog
      v-model="deleteOpen"
      :title="'Delete ' + selected?.key + '?'"
      :close-on-click-modal="!deleting"
      :close-on-press-escape="!deleting"
    >
      <div class="risk-notice">
        <p>
          Project <strong>{{ scope.project?.name }}</strong>
        </p>
        <p>
          Environment <strong>{{ scope.environment?.name }}</strong>
        </p>
        <p>
          Key <strong class="mono">{{ selected?.key }}</strong>
        </p>
      </div>
      <p v-if="deleteError" class="feedback error mt-3" role="alert">
        {{ deleteError }}
      </p>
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
