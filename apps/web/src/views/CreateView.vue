<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import ResourceForm from '@/components/ResourceForm.vue'
import JsonEditor from '@/components/JsonEditor.vue'
import { jsonError } from '@/resource/json'
import { createResource, downloadExample, requestError } from '@/resource'
import { useSubmission } from '@/resource/useSubmission'
import { useScope } from '@/scope'
import type { JsonValue, SettingType } from '@config-manager/contracts'

const router = useRouter()
const scope = useScope()
const draft = ref('')
const downloading = ref(false)
const downloadError = ref('')
const { pending, error, saved, submit } = useSubmission()

function save() {
  if (pending.value || saved.value || !scope.canWrite || !scope.environmentId)
    return
  let input: unknown
  try {
    input = JSON.parse(draft.value)
  } catch (issue) {
    error.value = jsonError(draft.value, issue)
    return
  }
  if (
    !input ||
    typeof input !== 'object' ||
    !('key' in input) ||
    typeof input.key !== 'string' ||
    !('value' in input)
  ) {
    error.value = 'Enter a key and a value.'
    return
  }
  const value = input.value as JsonValue
  const inferred =
    typeof value === 'string'
      ? 'String'
      : typeof value === 'number'
      ? 'Number'
      : typeof value === 'boolean'
      ? 'Boolean'
      : 'JSON'
  const type = 'type' in input ? input.type : inferred
  if (!['String', 'Number', 'Boolean', 'JSON'].includes(String(type))) {
    error.value = 'Choose String, Number, Boolean or JSON.'
    return
  }
  const data = { key: input.key, value, type: type as SettingType }
  return submit(() => createResource(data), 'Create failed.')
}

async function download() {
  downloading.value = true
  downloadError.value = ''
  try {
    await downloadExample()
  } catch (issue) {
    downloadError.value = requestError(issue, 'Could not download the example.')
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-screen-md p-6">
    <div class="mb-4 flex flex-wrap justify-between gap-3">
      <h1 class="text-xl font-semibold">Create resource</h1>
      <el-button :loading="downloading" @click="download"
        >Download XLSX example</el-button
      >
    </div>
    <p v-if="downloadError" role="alert">{{ downloadError }}</p>
    <p class="mb-3">
      Example <code>{"key":"messages.greeting","value":"Hello"}</code>
    </p>
    <ResourceForm :pending="pending" :error="error" @save="save">
      <JsonEditor v-model="draft" label="Resource JSON" :disabled="pending" />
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
