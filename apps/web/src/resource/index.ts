import { isAxiosError } from 'axios'
import { api } from '@/auth'
import { useScope } from '@/scope'
import type {
  ApiError,
  SettingPage,
  TypedSetting,
  TypedSettingInput,
  SettingType,
  JsonValue,
} from '@config-manager/contracts'

const base = () => useScope().environmentUrl
const settings = () => base() + '/settings'
const item = (key: string) => settings() + '/' + encodeURIComponent(key)

export const getResources = async (q = '', value = '', page = 1) =>
  (await api.get<SettingPage>(settings(), { params: { q, value, page } })).data
export const getResource = async (key: string) =>
  (await api.get<TypedSetting>(item(key))).data
export const createResource = (resource: TypedSettingInput) =>
  api.post<TypedSetting>(settings(), resource)
export const updateResource = (
  key: string,
  resource: Omit<TypedSettingInput, 'key'>,
  version: number
) => api.put<TypedSetting>(item(key), { ...resource, version })
export const deleteResource = (key: string, version: number) =>
  api.delete(item(key), { data: { version } })
export const importResources = (data: unknown, preview: boolean) =>
  api.post<{ count: number; errors: { row: number; message: string }[] }>(
    base() + '/import',
    data,
    { params: { preview } }
  )

export function requestError(error: unknown, fallback: string) {
  return isAxiosError<ApiError>(error) &&
    typeof error.response?.data?.error === 'string'
    ? error.response.data.error
    : fallback
}

export function parseValue(raw: string, type: SettingType): JsonValue {
  if (type === 'String') return raw
  if (type === 'Number' && raw.trim() && Number.isFinite(Number(raw)))
    return Number(raw)
  if (type === 'Boolean' && (raw === 'true' || raw === 'false'))
    return raw === 'true'
  if (type === 'JSON') return JSON.parse(raw)
  throw new Error('Enter a valid ' + type.toLowerCase() + ' value.')
}

export function displayValue(value: JsonValue, type?: SettingType) {
  return typeof value === 'string' && type !== 'JSON'
    ? value
    : JSON.stringify(value)
}

async function download(path: string, filename: string) {
  const { data } = await api.get<Blob>(base() + path, { responseType: 'blob' })
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const downloadExample = () => download('/example', 'example.xlsx')
export const exportResources = () => download('/export', 'settings.json')
