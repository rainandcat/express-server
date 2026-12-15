<script setup lang="ts">
defineOptions({ name: 'AppLayout' })
</script>

<template>
  <header
    class="flex flex-wrap items-center justify-between gap-4 bg-primary px-6 py-4 text-white"
  >
    <strong>JSON Config Manager</strong>
    <nav aria-label="Main navigation" class="flex gap-5">
      <router-link to="/">Resources</router-link>
      <router-link to="/create">+ Create resource</router-link>
    </nav>
  </header>
  <router-view />
</template>
