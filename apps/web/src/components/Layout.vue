<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/auth'
import { requestError } from '@/resource'
import { useScope } from '@/scope'

defineOptions({ name: 'AppLayout' })
const auth = useAuth()
const scope = useScope()
const route = useRoute()
const router = useRouter()
const logoutError = ref('')
watch(
  () => auth.user,
  (identity) => {
    if (!identity && route.name !== 'login')
      void router.replace({ name: 'login' })
  }
)
async function logout() {
  logoutError.value = ''
  try {
    await auth.logout()
  } catch (issue) {
    logoutError.value = requestError(issue, 'Could not sign out. Try again.')
  }
}

async function changeProject(event: Event) {
  await scope.selectProject((event.target as HTMLSelectElement).value)
  await router.push('/')
}

async function changeEnvironment(event: Event) {
  scope.selectEnvironment((event.target as HTMLSelectElement).value)
  await router.push('/')
}
</script>

<template>
  <header
    class="flex flex-wrap items-center justify-between gap-4 bg-primary px-6 py-4 text-white"
  >
    <strong>JSON Config Manager</strong>
    <nav
      v-if="auth.user"
      aria-label="Main navigation"
      class="flex flex-wrap items-center gap-5"
    >
      <router-link to="/">Resources</router-link>
      <router-link v-if="scope.canWrite && scope.environmentId" to="/create"
        >+ Create resource</router-link
      >
      <router-link to="/projects">Projects</router-link>
      <router-link v-if="scope.environmentId" to="/history"
        >History</router-link
      >
      <router-link v-if="scope.role === 'Admin'" to="/audit">Audit</router-link>
      <router-link v-if="scope.role === 'Admin'" to="/members"
        >Members</router-link
      >
      <el-button @click="logout">Sign out</el-button>
    </nav>
  </header>
  <div
    v-if="auth.user"
    class="flex flex-wrap items-center gap-4 bg-white px-6 py-3"
  >
    <label v-if="scope.projects.length"
      >Project
      <select
        aria-label="Project"
        :value="scope.projectId"
        @change="changeProject"
      >
        <option
          v-for="project in scope.projects"
          :key="project.id"
          :value="project.id"
        >
          {{ project.name }}
        </option>
      </select>
    </label>
    <label v-if="scope.environments.length"
      >Environment
      <select
        aria-label="Environment"
        :value="scope.environmentId"
        @change="changeEnvironment"
      >
        <option
          v-for="environment in scope.environments"
          :key="environment.id"
          :value="environment.id"
        >
          {{ environment.name }}
        </option>
      </select>
    </label>
    <div v-if="scope.error" role="alert">
      {{ scope.error }}
      <el-button @click="scope.initialize(true)">Retry</el-button>
    </div>
  </div>
  <p v-if="logoutError" role="alert">{{ logoutError }}</p>
  <router-view />
</template>
