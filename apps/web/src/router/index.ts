import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { useAuth } from '@/auth'
import { useScope } from '@/scope'
import type { ProjectRole } from '@config-manager/contracts'

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    roles?: ProjectRole[]
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    {
      path: '/history',
      name: 'history',
      component: () => import('../views/HistoryView.vue'),
    },
    {
      path: '/audit',
      name: 'audit',
      component: () => import('../views/AuditView.vue'),
      meta: { roles: ['Admin'] },
    },
    {
      path: '/projects',
      name: 'projects',
      component: () => import('../views/ProjectsView.vue'),
    },
    {
      path: '/import',
      name: 'import',
      component: () => import('../views/ImportView.vue'),
      meta: { roles: ['Editor', 'Admin'] },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/members',
      name: 'members',
      component: () => import('../views/MembersView.vue'),
      meta: { roles: ['Admin'] },
    },
    {
      path: '/create',
      name: 'create',
      meta: { roles: ['Editor', 'Admin'] },
      component: () => import('../views/CreateView.vue'),
    },
    {
      path: '/edit',
      name: 'edit',
      meta: { roles: ['Editor', 'Admin'] },
      component: () => import('../views/EditView.vue'),
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuth()
  await auth.initialize()
  if (to.meta.public) return
  if (!auth.user) return { name: 'login', query: { redirect: to.fullPath } }
  const scope = useScope()
  await scope.initialize()
  if (to.meta.roles && (!scope.role || !to.meta.roles.includes(scope.role))) {
    return { name: 'home', query: { denied: '1' } }
  }
})

export default router
