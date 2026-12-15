<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import { useRoute, useRouter } from 'vue-router'
import type { SettingType } from '@config-manager/contracts'
import ResourceForm from '@/components/ResourceForm.vue'
import JsonEditor from '@/components/JsonEditor.vue'
import { jsonError } from '@/resource/json'
import {
  displayValue,
  getResource,
  parseValue,
  requestError,
  updateResource,
} from '@/resource'
import { useSubmission } from '@/resource/useSubmission'
import { useScope } from '@/scope'

const router = useRouter()
const route = useRoute()
const scope = useScope()
const key = computed(() =>
  typeof route.query.key === 'string' ? route.query.key : ''
)
const value = ref('')
const type = ref<SettingType>('String')
const version = ref(0)
const loading = ref(false)
const loadError = ref('')
const conflict = ref(false)
const latestDisplay = ref('')
const { pending, error, saved, submit } = useSubmission()
let latestLoad = 0

async function load(keepDraft = false) {
  const request = ++latestLoad
  const requestedKey = key.value
  loading.value = false
  loadError.value = ''
  conflict.value = false
  latestDisplay.value = ''
  if (!keepDraft) {
    version.value = 0
    error.value = ''
  }
  if (!requestedKey || !scope.environmentUrl) {
    loadError.value = 'Select a resource from the list to edit.'
    return
  }
  loading.value = true
  try {
    const row = await getResource(requestedKey)
    if (request !== latestLoad) return
    version.value = row.version
    if (keepDraft) {
      latestDisplay.value =
        'Current version ' +
        row.version +
        ': ' +
        displayValue(row.value, row.type)
      error.value = ''
    } else {
      type.value = row.type
      value.value = displayValue(row.value, row.type)
    }
  } catch (issue) {
    if (request !== latestLoad) return
    const message = requestError(issue, 'Could not load resource.')
    if (keepDraft) {
      error.value = message
      conflict.value = true
    } else loadError.value = message
  } finally {
    if (request === latestLoad) loading.value = false
  }
}

watch([key, () => scope.environmentUrl], () => load(), { immediate: true })

function save() {
  if (
    !scope.canWrite ||
    !version.value ||
    pending.value ||
    saved.value ||
    conflict.value
  )
    return
  let next
  try {
    next = parseValue(value.value, type.value)
  } catch (issue) {
    error.value =
      type.value === 'JSON'
        ? jsonError(value.value, issue)
        : issue instanceof Error
        ? issue.message
        : 'Invalid value.'
    return
  }
  return submit(async () => {
    try {
      await updateResource(
        key.value,
        { type: type.value, value: next },
        version.value
      )
    } catch (issue) {
      conflict.value = isAxiosError(issue) && issue.response?.status === 409
      throw issue
    }
  }, 'Update failed.')
}
</script>

<template>
  <main class="mx-auto max-w-screen-md p-6">
    <h1 class="mb-4 text-xl font-semibold">Edit resource</h1>
    <p v-if="loading && !version" role="status">Loading resource…</p>
    <div
      v-else-if="loadError"
      role="alert"
      class="flex flex-wrap items-center gap-4"
    >
      <p>{{ loadError }}</p>
      <el-button v-if="key" @click="load()">Retry</el-button>
      <router-link to="/">Back to resources</router-link>
    </div>
    <ResourceForm
      v-else-if="version"
      :pending="pending"
      :error="error"
      :disabled="conflict || loading"
      @save="save"
    >
      <el-input :model-value="key" aria-label="Resource key" disabled />
      <label
        >Type
        <select v-model="type">
          <option>String</option>
          <option>Number</option>
          <option>Boolean</option>
          <option>JSON</option>
        </select></label
      >
      <JsonEditor
        v-if="type === 'JSON'"
        v-model="value"
        label="Resource value"
        :disabled="pending"
      />
      <el-input
        v-else
        v-model="value"
        aria-label="Resource value"
        :disabled="pending"
      />
      <el-button v-if="conflict" :loading="loading" @click="load(true)"
        >Reload current version</el-button
      >
      <p v-if="latestDisplay" class="feedback mono" role="status">
        {{ latestDisplay }}
      </p>
    </ResourceForm>
    <el-dialog
      v-model="saved"
      title="Saved successfully"
      :show-close="false"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
    >
      <template #footer
        ><el-button type="primary" @click="router.push('/')"
          >Confirm</el-button
        ></template
      >
    </el-dialog>
  </main>
</template>
