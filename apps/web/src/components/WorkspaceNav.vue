<script setup lang="ts">
import { computed } from 'vue'
import { useScope } from '@/scope'

const scope = useScope()
defineEmits<{ navigate: [] }>()
const groups = computed(() => [
  {
    label: 'Workspace',
    links: [
      { to: '/dashboard', label: 'Dashboard', icon: '◫' },
      { to: '/', label: 'Resources', icon: '≡' },
      ...(scope.canWrite && scope.environmentId
        ? [
            { to: '/create', label: 'Create resource', icon: '+' },
            { to: '/import', label: 'Import settings', icon: '↓' },
          ]
        : []),
    ],
  },
  {
    label: 'Governance',
    links: [
      ...(scope.environmentId
        ? [{ to: '/history', label: 'History', icon: '◴' }]
        : []),
      ...(scope.role === 'Admin'
        ? [{ to: '/audit', label: 'Audit', icon: '≋' }]
        : []),
      { to: '/projects', label: 'Projects', icon: '◇' },
      ...(scope.role === 'Admin'
        ? [{ to: '/members', label: 'Members', icon: '◎' }]
        : []),
    ],
  },
])
</script>

<template>
  <nav aria-label="Main navigation" class="workspace-nav">
    <div v-for="group in groups" :key="group.label" class="nav-group">
      <p class="nav-category">{{ group.label }}</p>
      <router-link
        v-for="link in group.links"
        :key="link.to"
        :to="link.to"
        :aria-label="link.label"
        :title="link.label"
        @click="$emit('navigate')"
      >
        <span class="nav-glyph" aria-hidden="true">{{ link.icon }}</span>
        <span class="nav-caption">{{ link.label }}</span>
      </router-link>
    </div>
  </nav>
</template>
