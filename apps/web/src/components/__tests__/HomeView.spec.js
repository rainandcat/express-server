import { expect, it, vi } from 'vitest'
import HomeView from '../../views/HomeView.vue'
import { deleteResourcesApi } from '@/resource'

vi.mock('@/resource', () => ({ deleteResourcesApi: vi.fn() }))

it('combines key and value filters, including numeric zero', () => {
  const tableData = [
    { key: 'messages.count', value: 0 },
    { key: 'messages.other', value: 1 },
    { key: 'items.count', value: 0 },
  ]
  const result = HomeView.computed.filterData.call({
    tableData,
    searchKey: 'MESSAGES',
    searchValue: '0',
  })
  expect(result).toEqual([tableData[0]])
})

it('deletes the confirmed key and reloads the source after filtering', async () => {
  const vm = { getResources: vi.fn() }
  HomeView.methods.showDeleteDialog.call(vm, 'menu.page[1]')
  await HomeView.methods.deleteData.call(vm)
  expect(deleteResourcesApi).toHaveBeenCalledWith('menu.page[1]')
  expect(vm.getResources).toHaveBeenCalledTimes(1)
  expect(vm.dialogVisible).toBe(false)
})
