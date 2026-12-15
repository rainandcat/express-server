import { createApp, nextTick } from 'vue'
import ElementPlus from 'element-plus'
import { createPinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { deleteResource, getResources } from '@/resource'
import { useResources } from '@/resource/store'
import HomeView from '../../views/HomeView.vue'

vi.mock('@/resource', () => ({
  getResources: vi.fn(),
  deleteResource: vi.fn(),
  requestError: (_error: unknown, fallback: string) => fallback,
}))

it('filters string and zero values and reloads after deleting the selected key', async () => {
  vi.mocked(getResources)
    .mockResolvedValueOnce([
      { key: 'messages.count', value: 0 },
      { key: 'messages.other', value: 'Hello' },
      { key: 'items.count', value: 0 },
    ])
    .mockResolvedValueOnce([{ key: 'messages.other', value: 'Hello' }])
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: HomeView }],
  })
  await router.push('/')
  const pinia = createPinia()
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp(HomeView).use(pinia).use(router).use(ElementPlus)
  app.mount(root)
  async function filter(label: string, text: string) {
    const input = root.querySelector<HTMLInputElement>(
      `input[aria-label="${label}"]`
    )!
    input.value = text
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
  }
  try {
    await vi.waitFor(() => expect(root.textContent).toContain('messages.other'))
    await filter('Filter by value', 'Hello')
    expect(root.querySelector('tbody')?.textContent).toContain('messages.other')
    await filter('Filter by key', 'MESSAGES')
    await filter('Filter by value', '0')
    expect(root.querySelector('tbody')?.textContent).toContain('messages.count')
    expect(root.querySelector('tbody')?.textContent).not.toContain(
      'items.count'
    )
    await useResources(pinia).remove('messages.count')
    await nextTick()
    expect(deleteResource).toHaveBeenCalledWith('messages.count')
    expect(getResources).toHaveBeenCalledTimes(2)
    expect(root.textContent).toContain('No resources found.')
  } finally {
    app.unmount()
    root.remove()
  }
})
