<script setup lang="ts">
import { ref, watch } from 'vue'
import { api } from '@/auth'
import { useScope } from '@/scope'
import { requestError } from '@/resource'
import { utcTime } from '@/resource/time'
import type { AuditPage, SettingType } from '@config-manager/contracts'

const scope = useScope()
type Summary = { total: number; counts: Record<SettingType, number> }
const summary = ref<Summary>()
const recent = ref<AuditPage['rows']>()
const loading = ref(false)
const auditLoading = ref(false)
const error = ref('')
const auditError = ref('')
let summaryRequest = 0
let auditRequest = 0

async function load() {
  const request = ++summaryRequest
  const url = scope.environmentUrl
  loading.value = !!url
  error.value = ''
  summary.value = undefined
  if (!url) return
  try {
    const { data } = await api.get<Summary>(url + '/summary')
    if (request === summaryRequest && url === scope.environmentUrl)
      summary.value = data
  } catch (issue) {
    if (request === summaryRequest)
      error.value = requestError(issue, 'Could not load dashboard.')
  } finally {
    if (request === summaryRequest) loading.value = false
  }
}

async function loadRecent() {
  const request = ++auditRequest
  const url = scope.environmentUrl
  recent.value = undefined
  auditError.value = ''
  auditLoading.value = !!url && scope.role === 'Admin'
  if (!auditLoading.value) return
  try {
    const { data } = await api.get<AuditPage>(url + '/audit')
    if (request === auditRequest && url === scope.environmentUrl)
      recent.value = data.rows.slice(0, 5)
  } catch (issue) {
    if (request === auditRequest)
      auditError.value = requestError(issue, 'Could not load recent activity.')
  } finally {
    if (request === auditRequest) auditLoading.value = false
  }
}

watch(() => scope.environmentUrl, load, { immediate: true })
watch([() => scope.environmentUrl, () => scope.role], loadRecent, {
  immediate: true,
})
</script>

<template>
  <main class="page">
    <div class="page-heading">
      <div>
        <h1>Dashboard</h1>
        <p>Configuration overview for the selected environment.</p>
      </div>
      <div v-if="scope.environmentId" class="actions">
        <router-link class="outline-link" to="/">View settings</router-link>
        <router-link v-if="scope.canWrite" class="primary-link" to="/create"
          >New setting</router-link
        >
      </div>
    </div>
    <p v-if="!scope.environmentUrl" class="empty-state" role="status">
      Select an environment to view its dashboard.
    </p>
    <div v-else class="overview-layout">
      <section class="panel summary-panel" aria-label="Environment summary">
        <h2>Settings inventory</h2>
        <p v-if="loading" role="status">Loading dashboard…</p>
        <div v-else-if="error" class="feedback error" role="alert">
          {{ error }} <el-button @click="load">Retry summary</el-button>
        </div>
        <template v-else-if="summary">
          <dl class="headline-metric">
            <dt>Active settings</dt>
            <dd aria-label="Total settings">{{ summary.total }}</dd>
          </dl>
          <p v-if="!summary.total" class="muted">
            This environment has no settings yet.
          </p>
          <dl class="distribution">
            <div v-for="(count, type) in summary.counts" :key="type">
              <dt>{{ type }}</dt>
              <dd class="distribution-track">
                <span
                  :style="{
                    width:
                      (summary.total ? (count / summary.total) * 100 : 0) + '%',
                  }"
                />
              </dd>
              <dd class="mono">{{ count }}</dd>
            </div>
          </dl>
        </template>
      </section>
      <section
        v-if="scope.role === 'Admin'"
        class="panel activity-panel"
        aria-label="Recent activity"
      >
        <div class="section-heading">
          <h2>Recent activity</h2>
          <router-link to="/audit">View audit log</router-link>
        </div>
        <p v-if="auditLoading" role="status">Loading recent activity…</p>
        <div v-else-if="auditError" class="feedback error" role="alert">
          {{ auditError }}
          <el-button @click="loadRecent">Retry activity</el-button>
        </div>
        <p v-else-if="!recent?.length" class="muted">No recent activity.</p>
        <ol v-else class="compact-activity">
          <li v-for="event in recent" :key="event.id">
            <span class="type-pill">{{ event.action }}</span>
            <div>
              <router-link
                class="mono"
                :to="{ name: 'history', query: { key: event.key } }"
                >{{ event.key }}</router-link
              >
              <p class="muted">
                {{ event.actor || 'System' }} ·
                <time :datetime="event.createdAt">{{
                  utcTime(event.createdAt)
                }}</time>
              </p>
            </div>
          </li>
        </ol>
      </section>
    </div>
  </main>
</template>
