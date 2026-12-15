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
    <div class="page-heading">
      <div>
        <h1>Projects and environments</h1>
        <p>Review your project access and manage environments.</p>
      </div>
    </div>
    <section class="panel mb-5" aria-label="Accessible projects">
      <h2>Project access</h2>
      <ul v-if="scope.projects.length" class="timeline">
        <li
          v-for="project in scope.projects"
          :key="project.id"
          class="section-heading"
        >
          <strong>{{ project.name }}</strong>
          <span class="role-label">{{ project.role }}</span>
        </li>
      </ul>
      <p v-else class="muted">You have no project access yet.</p>
    </section>
    <form
      v-if="scope.canCreateProject"
      class="mb-5 actions"
      @submit.prevent="create('project')"
    >
      <el-input v-model="projectName" aria-label="New project name" required />
      <el-button type="primary" native-type="submit" :loading="pending"
        >Create project</el-button
      >
    </form>
    <form
      v-if="scope.role === 'Admin'"
      class="actions"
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
    <p v-if="error" class="feedback error mt-4" role="alert">{{ error }}</p>
    <p v-if="status" class="feedback mt-4" role="status">{{ status }}</p>
  </main>
</template>
