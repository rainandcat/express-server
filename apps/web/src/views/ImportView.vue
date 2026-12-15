<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import JsonEditor from '@/components/JsonEditor.vue'
import { importResources, requestError } from '@/resource'
import { jsonError } from '@/resource/json'
import { useScope } from '@/scope'

const scope = useScope()
const draft = ref('')
const pending = ref(false)
type Preview = { count: number; errors: { row: number; message: string }[] }
const results = ref<Preview>()
const sourceRows = ref(0)
const completed = ref('')
const failure = ref('')
const eligible = computed(
  () => !pending.value && !!results.value?.count && !results.value.errors.length
)
let revision = 0

function cancel() {
  revision++
  results.value = undefined
  sourceRows.value = 0
  completed.value = ''
  failure.value = ''
}

watch([draft, () => scope.environmentUrl], cancel)

async function submit(preview: boolean) {
  if (
    pending.value ||
    !scope.canWrite ||
    !scope.environmentUrl ||
    (!preview && !eligible.value)
  )
    return
  let input
  try {
    input = JSON.parse(draft.value)
  } catch (issue) {
    failure.value = jsonError(draft.value, issue)
    return
  }
  sourceRows.value = Array.isArray(input?.settings) ? input.settings.length : 0
  const request = ++revision
  pending.value = true
  results.value = undefined
  failure.value = ''
  completed.value = ''
  try {
    const { data } = await importResources(input, preview)
    if (request !== revision) return
    if (preview) results.value = data
    else completed.value = 'Imported ' + data.count + ' settings.'
  } catch (issue) {
    if (request !== revision) return
    if (
      isAxiosError<Preview>(issue) &&
      Array.isArray(issue.response?.data?.errors)
    )
      results.value = issue.response?.data
    else
      failure.value = requestError(
        issue,
        'Import failed. Preview the current rows again.'
      )
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="page max-w-screen-md">
    <div class="page-heading">
      <div>
        <h1>Import settings</h1>
        <p>
          Paste a format 1 export. To update an existing key, include its
          current version.
        </p>
      </div>
    </div>
    <section class="panel" aria-label="Import draft">
      <JsonEditor v-model="draft" label="Settings JSON" :disabled="pending" />
      <div class="actions mt-4">
        <el-button :loading="pending" @click="submit(true)"
          >Preview import</el-button
        >
        <el-button v-if="results" @click="cancel">Cancel preview</el-button>
        <el-button type="primary" :disabled="!eligible" @click="submit(false)"
          >Import</el-button
        >
      </div>
    </section>
    <section v-if="results" class="panel mt-4" aria-label="Import preview">
      <h2>Import preview</h2>
      <p role="status">
        {{
          results.errors.length
            ? Math.max(0, sourceRows - results.errors.length) +
              ' of ' +
              sourceRows +
              ' rows valid. Resolve all flagged rows before importing.'
            : results.count +
              (results.count === 1
                ? ' setting ready to import.'
                : ' settings ready to import.')
        }}
      </p>
      <ul v-if="results.errors.length" class="timeline" role="alert">
        <li v-for="error in results.errors" :key="error.row">
          <strong>Row {{ error.row }}</strong>
          <p>{{ error.message }}</p>
        </li>
      </ul>
    </section>
    <p v-if="completed" class="feedback mt-4" role="status">{{ completed }}</p>
    <p v-if="failure" class="feedback error mt-4" role="alert">{{ failure }}</p>
  </main>
</template>
