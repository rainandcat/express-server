import { createApp, nextTick } from 'vue'
import ElementPlus from 'element-plus'
import { createPinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { deleteResource, getResources } from '@/resource'
import { useResources } from '@/resource/store'
import HomeView from '../../views/HomeView.vue'
import type { TypedSetting } from '@config-manager/contracts'

vi.mock('@/scope', () => ({
  useScope: () => ({ environmentUrl: '/isolated', canWrite: true }),
}))
vi.mock('@/resource', () => ({
  getResources: vi.fn(),
  deleteResource: vi.fn(),
  displayValue: (value: unknown) => String(value),
  requestError: (_error: unknown, fallback: string) => fallback,
}))

it('sends string and zero filters to the API and reloads after deletion', async () => {
  let rows: TypedSetting[] = [
    { key: 'messages.count', value: 0, version: 1, type: 'Number' },
    { key: 'messages.other', value: 'Hello', version: 1, type: 'String' },
    { key: 'items.count', value: 0, version: 1, type: 'Number' },
  ]
  vi.mocked(getResources).mockImplementation(async (key = '', value = '') => {
    const selected = rows.filter(
      (row) =>
        row.key.includes(key.toLowerCase()) && String(row.value).includes(value)
    )
    return { rows: selected, total: selected.length, page: 1, size: 25 }
  })
  vi.mocked(deleteResource).mockImplementation(async (key) => {
    rows = rows.filter((row) => row.key !== key)
    return {} as Awaited<ReturnType<typeof deleteResource>>
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: HomeView },
      { path: '/import', component: HomeView },
      { path: '/create', component: HomeView },
      { path: '/history', name: 'history', component: HomeView },
    ],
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
    await vi.waitFor(() =>
      expect(root.querySelector('tbody')?.textContent).toContain(
        'messages.other'
      )
    )
    await filter('Filter by key', 'MESSAGES')
    await filter('Filter by value', '0')
    await vi.waitFor(() =>
      expect(root.querySelector('tbody')?.textContent).toContain(
        'messages.count'
      )
    )
    expect(root.querySelector('tbody')?.textContent).not.toContain(
      'items.count'
    )
    const store = useResources(pinia)
    await store.remove(store.rows[0], 'MESSAGES', '0')
    await nextTick()
    expect(deleteResource).toHaveBeenCalledWith('messages.count', 1)
    expect(getResources).toHaveBeenLastCalledWith('MESSAGES', '0', 1)
    expect(root.textContent).toContain('No resources found.')
  } finally {
    app.unmount()
    root.remove()
  }
})
