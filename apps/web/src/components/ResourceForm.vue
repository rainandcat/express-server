<script setup lang="ts">
defineProps<{ pending: boolean; error: string; disabled?: boolean }>()
defineEmits<{ save: [] }>()
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="$emit('save')">
    <slot />
    <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
    <el-button
      class="self-end"
      type="primary"
      native-type="submit"
      :loading="pending"
      :disabled="pending || disabled"
    >
      Save
    </el-button>
  </form>
</template>
