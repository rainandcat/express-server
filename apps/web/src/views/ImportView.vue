<script setup lang="ts">
import { ref, watch } from 'vue'
import { importResources, requestError } from '@/resource'
import { useScope } from '@/scope'

const scope = useScope()
const draft = ref('')
const pending = ref(false)
const checked = ref(false)
const errors = ref<{ row: number; message: string }[]>([])
const message = ref('')
const failure = ref('')
watch([draft, () => scope.environmentId], () => {
  checked.value = false
  errors.value = []
  message.value = ''
  failure.value = ''
})

async function submit(preview: boolean) {
  if (pending.value || (!preview && !checked.value)) return
  pending.value = true
  errors.value = []
  failure.value = ''
  message.value = ''
  try {
    const { data } = await importResources(JSON.parse(draft.value), preview)
    errors.value = data.errors
    checked.value = preview && !data.errors.length
    if (!data.errors.length)
      message.value =
        (preview ? 'Ready to import ' : 'Imported ') + data.count + ' settings.'
  } catch (issue) {
    checked.value = false
    failure.value = requestError(
      issue,
      issue instanceof SyntaxError
        ? 'Enter valid JSON.'
        : 'Import failed. Preview the current rows again.'
    )
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-screen-md p-6">
    <h1 class="mb-4 text-xl font-semibold">Import settings</h1>
    <p class="mb-4">
      Paste a format 1 export. To update an existing key, include its current
      version.
    </p>
    <el-input
      v-model="draft"
      type="textarea"
      :rows="10"
      aria-label="Settings JSON"
      :disabled="pending"
    />
    <div class="mt-4 flex gap-3">
      <el-button :loading="pending" @click="submit(true)"
        >Preview import</el-button
      >
      <el-button
        type="primary"
        :disabled="!checked || pending"
        @click="submit(false)"
        >Import</el-button
      >
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <ul v-if="errors.length" role="alert">
      <li v-for="error in errors" :key="error.row">
        Row {{ error.row }} · {{ error.message }}
      </li>
    </ul>
  </main>
</template>
