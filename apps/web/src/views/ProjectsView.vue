<script setup lang="ts">
import { ref } from 'vue'
import { api } from '@/auth'
import { useScope } from '@/scope'
import { requestError } from '@/resource'
import type {
  EnvironmentSummary,
  ProjectSummary,
} from '@config-manager/contracts'

const scope = useScope()
const projectName = ref('')
const environmentName = ref('')
const error = ref('')
const status = ref('')
const pending = ref(false)

async function create(kind: 'project' | 'environment') {
  if (pending.value) return
  pending.value = true
  error.value = ''
  status.value = ''
  try {
    if (kind === 'project') {
      const { data } = await api.post<ProjectSummary>('/projects', {
        name: projectName.value,
      })
      await scope.initialize(true)
      await scope.selectProject(data.id)
      projectName.value = ''
    } else {
      const { data } = await api.post<EnvironmentSummary>(
        scope.projectUrl + '/environments',
        { name: environmentName.value }
      )
      await scope.selectProject(scope.projectId)
      scope.selectEnvironment(data.id)
      environmentName.value = ''
    }
    status.value = 'Saved.'
  } catch (issue) {
    error.value = requestError(issue, 'Could not save.')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-screen-md p-6">
    <h1 class="mb-4 text-xl font-semibold">Projects and environments</h1>
    <ul class="mb-5">
      <li v-for="project in scope.projects" :key="project.id">
        {{ project.name }} · {{ project.role }}
      </li>
    </ul>
    <form
      v-if="scope.canCreateProject"
      class="mb-5 flex gap-3"
      @submit.prevent="create('project')"
    >
      <el-input v-model="projectName" aria-label="New project name" required />
      <el-button type="primary" native-type="submit" :loading="pending"
        >Create project</el-button
      >
    </form>
    <form
      v-if="scope.role === 'Admin'"
      class="flex gap-3"
      @submit.prevent="create('environment')"
    >
      <el-input
        v-model="environmentName"
        aria-label="New environment name"
        required
      />
      <el-button type="primary" native-type="submit" :loading="pending"
        >Create environment</el-button
      >
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="status" role="status">{{ status }}</p>
  </main>
</template>
