<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ResourceForm from '@/components/ResourceForm.vue'
import { getResources, requestError, updateResource } from '@/resource'
import { useSubmission } from '@/resource/useSubmission'

const router = useRouter()
const route = useRoute()
const key = computed(() =>
  typeof route.query.key === 'string' ? route.query.key : ''
)
const value = ref('')
const numeric = ref(false)
const loading = ref(false)
const loadError = ref('')
const loaded = ref(false)
const { pending, error, saved, submit } = useSubmission()
let latestLoad = 0

async function load() {
  const request = ++latestLoad
  const requestedKey = key.value
  loading.value = false
  loadError.value = ''
  loaded.value = false
  if (!requestedKey) {
    loadError.value = 'Select a resource from the list to edit.'
    return
  }
  loading.value = true
  try {
    const row = (await getResources()).find((item) => item.key === requestedKey)
    if (request !== latestLoad) return
    if (!row) {
      loadError.value = 'Resource no longer exists.'
      return
    }
    value.value = String(row.value)
    numeric.value = typeof row.value === 'number'
    loaded.value = true
  } catch (issue) {
    if (request === latestLoad)
      loadError.value = requestError(issue, 'Could not load resource.')
  } finally {
    if (request === latestLoad) loading.value = false
  }
}

watch(key, load, { immediate: true })

function save() {
  if (!loaded.value || pending.value || saved.value) return
  const next = numeric.value ? Number(value.value) : value.value
  if (numeric.value && (!value.value.trim() || !Number.isFinite(next))) {
    error.value = 'Enter a valid number.'
    return
  }
  return submit(() => updateResource(key.value, next), 'Update failed.')
}
</script>

<template>
  <main class="mx-auto max-w-screen-md p-6">
    <h1 class="mb-4 text-xl font-semibold">Edit resource</h1>
    <p v-if="loading" role="status">Loading resource…</p>
    <div
      v-else-if="loadError"
      role="alert"
      class="flex flex-wrap items-center gap-4"
    >
      <p>{{ loadError }}</p>
      <el-button v-if="key" @click="load">Retry</el-button>
      <router-link to="/">Back to resources</router-link>
    </div>
    <ResourceForm
      v-else-if="loaded"
      :pending="pending"
      :error="error"
      @save="save"
    >
      <el-input :model-value="key" aria-label="Resource key" disabled />
      <el-input v-model="value" aria-label="Resource value" />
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
