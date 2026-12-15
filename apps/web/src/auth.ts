import axios, { isAxiosError } from 'axios'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { SessionUser } from '@config-manager/contracts'

type Session = { accessToken: string; expiresAt: string; user: SessionUser }
const authClient = axios.create({ baseURL: '/api/auth', timeout: 10000 })
export const user = ref<SessionUser | null>(null)
export const sessionExpired = ref(false)
let accessToken = ''
let refreshPending: Promise<boolean> | undefined
let initialized = false

function apply(session: Session) {
  accessToken = session.accessToken
  user.value = session.user
  sessionExpired.value = false
}

function clear(expired: boolean) {
  accessToken = ''
  user.value = null
  sessionExpired.value = expired
}

export const api = axios.create({ baseURL: '/api', timeout: 10000 })
api.interceptors.request.use((config) => {
  if (accessToken) config.headers.set('Authorization', 'Bearer ' + accessToken)
  return config
})

function refresh() {
  refreshPending ??= authClient
    .post<Session>('/refresh')
    .then(({ data }) => {
      apply(data)
      return true
    })
    .catch((error: unknown) => {
      if (isAxiosError(error) && error.response?.status === 401)
        clear(!!accessToken)
      return false
    })
    .finally(() => {
      refreshPending = undefined
    })
  return refreshPending
}

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (
    !isAxiosError(error) ||
    error.response?.status !== 401 ||
    !error.config ||
    !accessToken ||
    error.config.headers.has('X-Session-Retry')
  )
    throw error
  const previous = error.config.headers.get('Authorization')
  if (previous === 'Bearer ' + accessToken && !(await refresh())) throw error
  return api.request({
    ...error.config,
    headers: { ...error.config.headers, 'X-Session-Retry': '1' },
  })
})
export const useAuth = defineStore('auth', () => {
  async function initialize() {
    if (initialized) return
    await refresh()
    initialized = true
  }

  async function login(email: string, password: string) {
    const { data } = await authClient.post<Session>('/login', {
      email,
      password,
    })
    apply(data)
    initialized = true
  }

  async function logout() {
    await refreshPending
    await api.post('/auth/logout')
    clear(false)
  }

  async function reloadUser() {
    const { data } = await api.get<SessionUser>('/auth/me')
    user.value = data
  }

  return { user, sessionExpired, initialize, login, logout, reloadUser }
})
