<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, useAuth } from '@/auth'
import { requestError } from '@/resource'
import { useScope } from '@/scope'
import type { ProjectRole, SessionUser } from '@config-manager/contracts'

const auth = useAuth()
const scope = useScope()
const members = ref<SessionUser[]>([])
const email = ref('')
const password = ref('')
const role = ref<ProjectRole>('Viewer')
const error = ref('')
const pending = ref(false)
const status = ref('')
const loading = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    members.value = (
      await api.get<SessionUser[]>(scope.projectUrl + '/members')
    ).data
  } catch (issue) {
    error.value = requestError(issue, 'Could not load members.')
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function save() {
  if (pending.value) return
  pending.value = true
  error.value = ''
  status.value = ''
  try {
    await api.put(scope.projectUrl + '/members', {
      email: email.value,
      role: role.value,
      password: password.value || undefined,
    })
    password.value = ''
    await load()
    await auth.reloadUser()
    status.value = 'Member saved.'
  } catch (issue) {
    error.value = requestError(issue, 'Could not save member.')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-screen-md p-6">
    <div class="page-heading">
      <div>
        <h1>Project members</h1>
        <p>Manage access for {{ scope.project?.name }}.</p>
      </div>
    </div>
    <section class="panel mb-5" aria-label="Current members">
      <p v-if="loading" role="status">Loading members…</p>
      <p v-else-if="!members.length && !error" role="status">
        No members found.
      </p>
      <table v-else class="w-full text-left">
        <thead>
          <tr>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="member in members" :key="member.id">
            <td class="break-all py-2">{{ member.email }}</td>
            <td>
              <span class="role-label">{{ member.role }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <el-button v-if="error" @click="load">Retry members</el-button>
    </section>
    <form class="flex flex-col gap-4" @submit.prevent="save">
      <label
        >Member email <el-input v-model="email" type="email" required
      /></label>
      <label
        >Role
        <select v-model="role">
          <option>Viewer</option>
          <option>Editor</option>
          <option>Admin</option>
        </select></label
      >
      <label
        >New account password
        <el-input
          v-model="password"
          type="password"
          autocomplete="new-password"
      /></label>
      <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
      <p v-if="status" class="feedback" role="status">{{ status }}</p>
      <el-button type="primary" native-type="submit" :loading="pending"
        >Save member</el-button
      >
    </form>
  </main>
</template>
