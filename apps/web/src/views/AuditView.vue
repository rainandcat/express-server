<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { AuditPage, AuditEvent } from '@config-manager/contracts'
import { api } from '@/auth'
import { requestError } from '@/resource'
import { utcTime } from '@/resource/time'
import { useScope } from '@/scope'

const scope = useScope()
const route = useRoute()
const router = useRouter()
const actor = ref('')
const action = ref('')
const since = ref('')
const until = ref('')
const data = ref<AuditPage>({ rows: [], total: 0, page: 1, size: 25 })
const loading = ref(false)
const error = ref('')
let requestId = 0
let previousEnvironment = ''
const actions = ['Initial', 'Create', 'Update', 'Delete', 'Import', 'Restore']

function queryText(name: string) {
  const value = route.query[name]
  return typeof value === 'string' ? value : ''
}

async function load(page = 1) {
  const request = ++requestId
  loading.value = false
  error.value = ''
  data.value = { rows: [], total: 0, page, size: 25 }
  if (!scope.environmentUrl || scope.role !== 'Admin') return
  loading.value = true
  try {
    const result = await api.get<AuditPage>(scope.environmentUrl + '/audit', {
      params: {
        actor: actor.value,
        action: action.value,
        page,
        since: since.value ? new Date(since.value).toISOString() : undefined,
        until: until.value ? new Date(until.value).toISOString() : undefined,
      },
    })
    if (request === requestId) data.value = result.data
  } catch (issue) {
    if (request === requestId)
      error.value = requestError(issue, 'Could not load audit events.')
  } finally {
    if (request === requestId) loading.value = false
  }
}

function clear() {
  actor.value = ''
  action.value = ''
  since.value = ''
  until.value = ''
}

function filterQuery(page: number) {
  return {
    actor: actor.value || undefined,
    action: action.value || undefined,
    since: since.value || undefined,
    until: until.value || undefined,
    page: page > 1 ? String(page) : undefined,
    project: scope.projectId,
    environment: scope.environmentId,
  }
}

async function apply(page = 1) {
  await router.replace({ name: 'audit', query: filterQuery(page) })
  await load(page)
}

function reset() {
  clear()
  void apply()
}

function historyLink(event: AuditEvent) {
  const previous =
    route.query.environment === scope.environmentId ? route.query : {}
  return {
    name: 'history',
    query: {
      ...previous,
      project: scope.projectId,
      environment: scope.environmentId,
      fromAudit: '1',
      key: event.key,
      version: String(event.version),
    },
  }
}

watch(
  () => scope.environmentUrl,
  (url) => {
    const hadEnvironment = !!previousEnvironment
    previousEnvironment = url
    if (
      queryText('environment') === scope.environmentId &&
      scope.environmentId
    ) {
      actor.value = queryText('actor')
      action.value = queryText('action')
      since.value = queryText('since')
      until.value = queryText('until')
      const page = Number(queryText('page')) || 1
      void load(page > 0 && page <= 100000 && Number.isInteger(page) ? page : 1)
    } else {
      clear()
      void load()
      if (
        hadEnvironment &&
        url &&
        route.name === 'audit' &&
        route.query.environment
      ) {
        void router.replace({ name: 'audit' })
      }
    }
  },
  { immediate: true }
)
</script>

<template>
  <main class="page">
    <div class="page-heading">
      <div>
        <h1>Audit log</h1>
        <p>Trace changes in the selected environment to a setting version.</p>
      </div>
    </div>
    <section class="panel" aria-label="Audit filters">
      <form @submit.prevent="apply()">
        <div class="filter-grid">
          <label
            >Actor <el-input v-model="actor" placeholder="Email address"
          /></label>
          <label
            >Action
            <select v-model="action" aria-label="Action">
              <option value="">All actions</option>
              <option v-for="entry in actions" :key="entry">{{ entry }}</option>
            </select></label
          >
          <label
            >From (local time)
            <input v-model="since" aria-label="From" type="datetime-local"
          /></label>
          <label
            >To (local time)
            <input v-model="until" aria-label="To" type="datetime-local"
          /></label>
        </div>
        <div class="actions mt-4">
          <el-button type="primary" native-type="submit">Filter audit</el-button
          ><button class="quiet-button" type="button" @click="reset">
            Reset filters
          </button>
        </div>
      </form>
    </section>
    <section class="panel mt-4" aria-label="Audit timeline">
      <div class="section-heading">
        <h2>Timeline</h2>
        <span class="muted">Times in UTC</span>
      </div>
      <p v-if="loading" role="status">Loading audit events…</p>
      <div v-else-if="error" class="feedback error" role="alert">
        {{ error }} <el-button @click="load(data.page)">Retry</el-button>
      </div>
      <p v-else-if="!data.rows.length" role="status">No audit events found.</p>
      <ol v-else class="timeline">
        <li v-for="event in data.rows" :key="event.id">
          <div class="section-heading">
            <strong
              >{{ event.action }} · {{ event.key }} · V{{
                event.version
              }}</strong
            >
            <router-link :to="historyLink(event)">View version</router-link>
          </div>
          <p>
            {{ event.actor || 'System' }} ·
            <time :datetime="event.createdAt">{{
              utcTime(event.createdAt)
            }}</time>
          </p>
        </li>
      </ol>
      <nav
        v-if="data.total > data.size"
        aria-label="Audit pages"
        class="actions mt-4"
      >
        <el-button :disabled="data.page <= 1" @click="apply(data.page - 1)"
          >Previous</el-button
        >
        <span
          >Page {{ data.page }} of {{ Math.ceil(data.total / data.size) }}</span
        >
        <el-button
          :disabled="data.page * data.size >= data.total"
          @click="apply(data.page + 1)"
          >Next</el-button
        >
      </nav>
    </section>
  </main>
</template>
