<script setup lang="ts">
import { ref, watch } from 'vue'
import { api } from '@/auth'
import { useScope } from '@/scope'
import { requestError } from '@/resource'
import type { SettingType } from '@config-manager/contracts'

const scope = useScope()
const summary = ref<{ total: number; counts: Record<SettingType, number> }>()
const loading = ref(false)
const error = ref('')
let latest = 0

async function load() {
  const request = ++latest
  loading.value = false
  error.value = ''
  summary.value = undefined
  if (!scope.environmentUrl) return
  loading.value = true
  try {
    const { data } = await api.get<{
      total: number
      counts: Record<SettingType, number>
    }>(scope.environmentUrl + '/summary')
    if (request === latest) summary.value = data
  } catch (issue) {
    if (request === latest)
      error.value = requestError(issue, 'Could not load dashboard.')
  } finally {
    if (request === latest) loading.value = false
  }
}

watch(() => scope.environmentUrl, load, { immediate: true })
</script>

<template>
  <main class="mx-auto max-w-screen-xl p-6">
    <h1 class="mb-2 text-2xl font-semibold">Dashboard</h1>
    <p v-if="scope.project && scope.environment" class="mb-5">
      {{ scope.project.name }} · {{ scope.environment.name }}
    </p>
    <p v-if="loading" role="status">Loading dashboard…</p>
    <div v-else-if="error" role="alert">
      {{ error }} <el-button @click="load">Retry</el-button>
    </div>
    <p v-else-if="!summary" role="status">
      Select an environment to view its dashboard.
    </p>
    <dl v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <div class="app-surface rounded-lg border p-4">
        <dt>Total settings</dt>
        <dd aria-label="Total settings" class="text-3xl font-semibold">
          {{ summary.total }}
        </dd>
      </div>
      <div
        v-for="(count, type) in summary.counts"
        :key="type"
        class="app-surface rounded-lg border p-4"
      >
        <dt>{{ type }}</dt>
        <dd class="text-3xl font-semibold">{{ count }}</dd>
      </div>
    </dl>
    <router-link v-if="scope.environmentId" class="mt-5 inline-block" to="/"
      >View settings</router-link
    >
  </main>
</template>
