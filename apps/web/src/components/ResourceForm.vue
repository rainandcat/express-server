<script setup lang="ts">
defineProps<{ pending: boolean; error: string }>()
defineEmits<{ save: [] }>()
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="$emit('save')">
    <slot />
    <p v-if="error" role="alert">{{ error }}</p>
    <el-button
      class="self-end"
      type="primary"
      native-type="submit"
      :loading="pending"
      :disabled="pending"
    >
      Save
    </el-button>
  </form>
</template>
