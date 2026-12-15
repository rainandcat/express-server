<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import ResourceForm from '@/components/ResourceForm.vue'
import { createResource, downloadExample, requestError } from '@/resource'
import { useSubmission } from '@/resource/useSubmission'

const router = useRouter()
const draft = ref('')
const downloading = ref(false)
const downloadError = ref('')
const { pending, error, saved, submit } = useSubmission()

function save() {
  if (pending.value || saved.value) return
  let input: unknown
  try {
    input = JSON.parse(draft.value)
  } catch {
    error.value = 'Enter valid JSON.'
    return
  }
  if (
    !input ||
    typeof input !== 'object' ||
    !('key' in input) ||
    typeof input.key !== 'string' ||
    !('value' in input) ||
    !(
      typeof input.value === 'string' ||
      (typeof input.value === 'number' && Number.isFinite(input.value))
    )
  ) {
    error.value = 'Enter a key and a string or finite number value.'
    return
  }
  const data = { key: input.key, value: input.value }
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
      <el-input
        v-model="draft"
        aria-label="Resource JSON"
        type="textarea"
        :rows="6"
      />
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
