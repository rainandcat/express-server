<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/auth'
import { requestError } from '@/resource'
import { useScope } from '@/scope'
import { useTheme } from '@/theme'

defineOptions({ name: 'AppLayout' })
const auth = useAuth()
const scope = useScope()
const route = useRoute()
const router = useRouter()
const { theme, toggleTheme } = useTheme()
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
  <div :class="auth.user ? 'app-shell' : 'min-h-screen'">
    <aside v-if="auth.user" class="app-rail">
      <strong class="px-3">JSON Config Manager</strong>
      <nav aria-label="Main navigation" class="mt-6 space-y-1">
        <router-link to="/dashboard">Dashboard</router-link>
        <router-link to="/">Resources</router-link>
        <router-link v-if="scope.canWrite && scope.environmentId" to="/create"
          >+ Create resource</router-link
        >
        <router-link v-if="scope.environmentId" to="/history"
          >History</router-link
        >
        <router-link v-if="scope.role === 'Admin'" to="/audit"
          >Audit</router-link
        >
        <router-link to="/projects">Projects</router-link>
        <router-link v-if="scope.role === 'Admin'" to="/members"
          >Members</router-link
        >
      </nav>
    </aside>
    <div class="app-content min-w-0">
      <header class="app-toolbar flex flex-wrap justify-between gap-3">
        <div>
          <nav
            v-if="auth.user && scope.project"
            aria-label="Breadcrumb"
            class="app-breadcrumb mb-2"
          >
            {{ scope.project.name }}
            <template v-if="scope.environment">
              / {{ scope.environment.name }}</template
            >
            <template v-if="route.meta.title">
              / {{ route.meta.title }}</template
            >
          </nav>
          <strong v-else>JSON Config Manager</strong>
          <div v-if="auth.user" class="flex flex-wrap items-center gap-3">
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
            <span
              v-if="scope.environment"
              class="environment-token"
              :data-production="
                scope.environment.name.toLowerCase() === 'production'
              "
              >{{ scope.environment.name }}</span
            >
          </div>
        </div>
        <div class="flex flex-wrap items-start gap-2">
          <el-button @click="toggleTheme">{{
            theme === 'dark' ? 'Light theme' : 'Dark theme'
          }}</el-button>
          <el-button v-if="auth.user" @click="logout">Sign out</el-button>
        </div>
      </header>
      <div v-if="auth.user && scope.error" class="p-4" role="alert">
        {{ scope.error }}
        <el-button @click="scope.initialize(true)">Retry</el-button>
      </div>
      <p v-if="logoutError" class="p-4" role="alert">{{ logoutError }}</p>
      <router-view />
    </div>
  </div>
</template>
