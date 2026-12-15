<script setup lang="ts">
import { computed, ref } from 'vue'
import { jsonError, jsonTokens } from '@/resource/json'

const props = defineProps<{ label: string; disabled?: boolean }>()
const model = defineModel<string>({ required: true })
const validation = ref('')
const textarea = ref<HTMLTextAreaElement>()
const highlight = ref<HTMLPreElement>()
const tokens = computed(() => jsonTokens(model.value))
const errorId =
  'json-' + props.label.toLowerCase().replace(/\W+/g, '-') + '-error'

function format() {
  try {
    model.value = JSON.stringify(JSON.parse(model.value), null, 2)
    validation.value = ''
  } catch (issue) {
    validation.value = jsonError(model.value, issue)
  }
  textarea.value?.focus()
}

function syncScroll() {
  if (highlight.value && textarea.value) {
    highlight.value.scrollTop = textarea.value.scrollTop
    highlight.value.scrollLeft = textarea.value.scrollLeft
  }
}
</script>

<template>
  <div class="json-editor">
    <div class="editor-toolbar">
      <span>{{ label }}</span>
      <button
        type="button"
        class="quiet-button"
        :disabled="disabled"
        @click="format"
      >
        Format JSON
      </button>
    </div>
    <div class="editor-source">
      <pre
        ref="highlight"
        aria-hidden="true"
      ><span v-for="(token, index) in tokens" :key="index" :class="'json-token-' + token.kind">{{ token.text }}</span>{{ '\n' }}</pre>
      <textarea
        ref="textarea"
        v-model="model"
        :aria-label="label"
        :disabled="disabled"
        :aria-invalid="!!validation"
        :aria-describedby="validation ? errorId : undefined"
        spellcheck="false"
        wrap="off"
        autocapitalize="off"
        autocomplete="off"
        @input="validation = ''"
        @scroll="syncScroll"
      />
    </div>
    <p v-if="validation" :id="errorId" class="feedback error" role="alert">
      {{ validation }}
    </p>
  </div>
</template>
