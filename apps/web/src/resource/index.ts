import axios, { isAxiosError } from 'axios'
import type {
  ApiError,
  Resource,
  ResourceValue,
} from '@config-manager/contracts'

const api = axios.create({ baseURL: '/api', timeout: 10000 })
const resourcePath = (key: string) => '/resources/' + encodeURIComponent(key)

export const getResources = async () =>
  (await api.get<Resource[]>('/resources')).data
export const createResource = (resource: Resource) =>
  api.post<Resource>('/resources', resource)
export const updateResource = (key: string, value: ResourceValue) =>
  api.put<Resource>(resourcePath(key), { value })
export const deleteResource = (key: string) => api.delete(resourcePath(key))

export function requestError(error: unknown, fallback: string) {
  return isAxiosError<ApiError>(error)
    ? error.response?.data?.error || fallback
    : fallback
}

export async function downloadExample() {
  const { data } = await api.get<Blob>('/download/example', {
    responseType: 'blob',
  })
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = 'example.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
