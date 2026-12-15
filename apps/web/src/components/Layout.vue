<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/auth'
import { requestError } from '@/resource'
import { useScope } from '@/scope'
import { useTheme } from '@/theme'
import WorkspaceNav from './WorkspaceNav.vue'

defineOptions({ name: 'AppLayout' })
const auth = useAuth()
const scope = useScope()
const route = useRoute()
const router = useRouter()
const { theme, toggleTheme } = useTheme()
const logoutError = ref('')
const collapsed = ref(localStorage.getItem('config.sidebar') === 'closed')
const drawer = ref(false)
const menu = ref<HTMLButtonElement>()
const close = ref<HTMLButtonElement>()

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

function toggleSidebar() {
  collapsed.value = !collapsed.value
  localStorage.setItem('config.sidebar', collapsed.value ? 'closed' : 'open')
}

function goToResourcesIfNeeded() {
  if (route.name === 'audit') void router.replace({ name: 'audit' })
  else if (route.name !== 'dashboard') void router.push('/')
}

async function changeProject(event: Event) {
  await scope.selectProject((event.target as HTMLSelectElement).value)
  if (route.name === 'audit' && scope.role !== 'Admin') await router.push('/')
  else goToResourcesIfNeeded()
}

function changeEnvironment(event: Event) {
  scope.selectEnvironment((event.target as HTMLSelectElement).value)
  goToResourcesIfNeeded()
}

function restoreMenuFocus() {
  void nextTick(() => menu.value?.focus())
}
</script>

<template>
  <a class="skip-link" href="#workspace">Skip to content</a>
  <div
    :class="
      auth.user ? ['app-shell', { 'rail-closed': collapsed }] : 'signed-out'
    "
  >
    <aside v-if="auth.user" class="app-rail">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">C</span
        ><strong class="nav-caption">Config Manager</strong>
      </div>
      <button
        class="rail-toggle"
        type="button"
        :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        :aria-expanded="!collapsed"
        @click="toggleSidebar"
      >
        {{ collapsed ? '»' : '«' }}
      </button>
      <WorkspaceNav />
    </aside>
    <el-dialog
      v-if="auth.user"
      v-model="drawer"
      title="Navigation"
      class="nav-drawer"
      :show-close="false"
      @opened="close?.focus()"
      @closed="restoreMenuFocus"
    >
      <button
        ref="close"
        class="quiet-button"
        type="button"
        @click="drawer = false"
      >
        Close menu
      </button>
      <WorkspaceNav @navigate="drawer = false" />
    </el-dialog>
    <div class="app-content">
      <header class="app-header">
        <div class="context-bar">
          <button
            v-if="auth.user"
            ref="menu"
            class="menu-trigger quiet-button"
            type="button"
            :aria-expanded="drawer"
            aria-haspopup="dialog"
            @click="drawer = true"
          >
            Menu
          </button>
          <nav
            v-if="auth.user && scope.project"
            aria-label="Breadcrumb"
            class="app-breadcrumb"
          >
            <router-link to="/projects">{{ scope.project.name }}</router-link
            ><span aria-hidden="true">/</span>
            <span aria-current="page">{{
              route.meta.title || 'Workspace'
            }}</span>
          </nav>
          <div v-else class="brand">
            <span class="brand-mark" aria-hidden="true">C</span
            ><strong>Config Manager</strong>
          </div>
          <div class="session-tools">
            <span v-if="scope.role && auth.user" class="role-label">{{
              scope.role
            }}</span>
            <button class="quiet-button" type="button" @click="toggleTheme">
              {{ theme === 'dark' ? 'Light theme' : 'Dark theme' }}
            </button>
            <button
              v-if="auth.user"
              class="quiet-button"
              type="button"
              @click="logout"
            >
              Sign out
            </button>
          </div>
        </div>
        <div v-if="auth.user" class="scope-bar">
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
          <label
            v-if="scope.environments.length"
            class="environment-token"
            :data-production="
              scope.environment?.name.toLowerCase() === 'production'
            "
          >
            <span
              >Environment
              <span
                v-if="scope.environment?.name.toLowerCase() === 'production'"
                aria-hidden="true"
                >▲</span
              ></span
            >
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
        </div>
      </header>
      <div v-if="auth.user && scope.error" class="feedback error" role="alert">
        {{ scope.error }}
        <el-button @click="scope.initialize(true)">Retry</el-button>
      </div>
      <p v-if="logoutError" class="feedback error" role="alert">
        {{ logoutError }}
      </p>
      <div id="workspace" tabindex="-1"><router-view /></div>
    </div>
  </div>
</template>
