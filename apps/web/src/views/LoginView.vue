<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/auth'
import { requestError } from '@/resource'

const auth = useAuth()
const route = useRoute()
const router = useRouter()
const email = ref('')
const password = ref('')
const pending = ref(false)
const error = ref('')

async function login() {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    await auth.login(email.value, password.value)
    const target = route.query.redirect
    await router.replace(
      typeof target === 'string' && /^\/(?!\/)/.test(target) ? target : '/'
    )
  } catch (issue) {
    error.value = requestError(issue, 'Could not sign in.')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="mx-auto max-w-sm p-6">
    <h1>Sign in</h1>
    <p class="muted mt-2">Use your account to access a project workspace.</p>
    <p v-if="auth.sessionExpired" role="status">
      Your session expired. Sign in to continue.
    </p>
    <form class="flex flex-col gap-4" @submit.prevent="login">
      <label
        >Email
        <el-input v-model="email" type="email" autocomplete="username" required
      /></label>
      <label
        >Password
        <el-input
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
      /></label>
      <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
      <el-button type="primary" native-type="submit" :loading="pending"
        >Sign in</el-button
      >
    </form>
  </main>
</template>
