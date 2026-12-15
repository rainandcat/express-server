<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/auth'
import { requestError } from '@/resource'

defineOptions({ name: 'AppLayout' })
const auth = useAuth()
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
      <router-link
        v-if="auth.user.role === 'Admin' || auth.user.role === 'Editor'"
        to="/create"
        >+ Create resource</router-link
      >
      <router-link v-if="auth.user.role === 'Admin'" to="/members"
        >Members</router-link
      >
      <el-button @click="logout">Sign out</el-button>
    </nav>
  </header>
  <p v-if="logoutError" role="alert">{{ logoutError }}</p>
  <router-view />
</template>
