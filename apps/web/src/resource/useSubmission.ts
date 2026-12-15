import { ref } from 'vue'
import { requestError } from '.'

export function useSubmission() {
  const pending = ref(false)
  const error = ref('')
  const saved = ref(false)

  async function submit(operation: () => Promise<unknown>, fallback: string) {
    if (pending.value || saved.value) return
    error.value = ''
    pending.value = true
    try {
      await operation()
      saved.value = true
    } catch (issue) {
      error.value = requestError(issue, fallback)
    } finally {
      pending.value = false
    }
  }

  return { pending, error, saved, submit }
}
