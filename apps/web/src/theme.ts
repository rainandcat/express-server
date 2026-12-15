import { ref, watch } from 'vue'

const theme = ref(
  localStorage.getItem('config.theme') === 'dark' ? 'dark' : 'light'
)
watch(
  theme,
  (mode) => {
    document.documentElement.classList.toggle('dark', mode === 'dark')
    localStorage.setItem('config.theme', mode)
  },
  { immediate: true }
)

export function useTheme() {
  function toggleTheme() {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
  }

  return { theme, toggleTheme }
}
