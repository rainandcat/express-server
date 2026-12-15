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

async function load() {
  members.value = (
    await api.get<SessionUser[]>(scope.projectUrl + '/members')
  ).data
}

onMounted(() =>
  load().catch((issue) => {
    error.value = requestError(issue, 'Could not load members.')
  })
)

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
    <h1 class="mb-4 text-xl font-semibold">Project members</h1>
    <table class="mb-5 w-full text-left">
      <thead>
        <tr>
          <th scope="col">Email</th>
          <th scope="col">Role</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="member in members" :key="member.id">
          <td>{{ member.email }}</td>
          <td>{{ member.role }}</td>
        </tr>
      </tbody>
    </table>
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
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-if="status" role="status">{{ status }}</p>
      <el-button type="primary" native-type="submit" :loading="pending"
        >Save member</el-button
      >
    </form>
  </main>
</template>
