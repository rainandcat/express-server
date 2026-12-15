import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type {
  EnvironmentSummary,
  ProjectSummary,
} from '@config-manager/contracts'
import { api, user } from '@/auth'

export const useScope = defineStore('scope', () => {
  const projects = ref<ProjectSummary[]>([])
  const environments = ref<EnvironmentSummary[]>([])
  const projectId = ref('')
  const environmentId = ref('')
  const ready = ref(false)
  const error = ref('')
  const project = computed(() =>
    projects.value.find((row) => row.id === projectId.value)
  )
  const environment = computed(() =>
    environments.value.find((row) => row.id === environmentId.value)
  )
  const role = computed(() => project.value?.role ?? null)
  const canWrite = computed(
    () => role.value === 'Editor' || role.value === 'Admin'
  )
  const canCreateProject = computed(() =>
    projects.value.some((row) => row.role === 'Admin')
  )
  const projectUrl = computed(
    () => '/projects/' + encodeURIComponent(projectId.value)
  )
  const environmentUrl = computed(() =>
    environmentId.value
      ? projectUrl.value +
        '/environments/' +
        encodeURIComponent(environmentId.value)
      : ''
  )
  let loadedUser = ''
  let latest = 0

  function selectEnvironment(id: string) {
    if (!environments.value.some((row) => row.id === id)) return
    environmentId.value = id
    localStorage.setItem('config.environment.' + projectId.value, id)
  }

  async function selectProject(id: string) {
    if (!projects.value.some((row) => row.id === id)) return
    const request = ++latest
    projectId.value = id
    environmentId.value = ''
    environments.value = []
    localStorage.setItem('config.project.' + user.value?.id, id)
    error.value = ''
    try {
      const { data } = await api.get<EnvironmentSummary[]>(
        projectUrl.value + '/environments'
      )
      if (request !== latest) return
      environments.value = data
      const stored = localStorage.getItem('config.environment.' + id)
      const selected =
        data.find((row) => row.id === stored) ??
        data.find((row) => row.name === 'Development') ??
        data[0]
      if (selected) selectEnvironment(selected.id)
    } catch {
      if (request === latest) error.value = 'Could not load environments.'
    }
  }

  async function initialize(force = false) {
    const id = user.value?.id ?? ''
    if (!force && ready.value && id === loadedUser) return
    if (id !== loadedUser) {
      projects.value = []
      environments.value = []
      projectId.value = ''
      environmentId.value = ''
      latest++
    }
    loadedUser = id
    ready.value = false
    error.value = ''
    if (!id) return
    try {
      const { data } = await api.get<ProjectSummary[]>('/projects')
      if (id !== user.value?.id) return
      projects.value = data
      const stored = localStorage.getItem('config.project.' + id)
      const selected = data.find((row) => row.id === stored) ?? data[0]
      if (selected) await selectProject(selected.id)
      ready.value = true
    } catch {
      error.value = 'Could not load projects.'
    }
  }

  return {
    projects,
    environments,
    projectId,
    environmentId,
    project,
    environment,
    role,
    canWrite,
    canCreateProject,
    projectUrl,
    environmentUrl,
    error,
    initialize,
    selectProject,
    selectEnvironment,
  }
})
