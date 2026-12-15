import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { useAuth } from '@/auth'
import { useScope } from '@/scope'
import type { ProjectRole } from '@config-manager/contracts'

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    roles?: ProjectRole[]
    title?: string
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
      meta: { title: 'Resources' },
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: () => import('../views/DashboardView.vue'),
      meta: { title: 'Dashboard' },
    },
    {
      path: '/history',
      name: 'history',
      meta: { title: 'History' },
      component: () => import('../views/HistoryView.vue'),
    },
    {
      path: '/audit',
      name: 'audit',
      component: () => import('../views/AuditView.vue'),
      meta: { roles: ['Admin'], title: 'Audit' },
    },
    {
      path: '/projects',
      name: 'projects',
      meta: { title: 'Projects' },
      component: () => import('../views/ProjectsView.vue'),
    },
    {
      path: '/import',
      name: 'import',
      component: () => import('../views/ImportView.vue'),
      meta: { roles: ['Editor', 'Admin'], title: 'Import' },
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
      meta: { roles: ['Admin'], title: 'Members' },
      component: () => import('../views/MembersView.vue'),
    },
    {
      path: '/create',
      name: 'create',
      meta: { roles: ['Editor', 'Admin'], title: 'Create resource' },
      component: () => import('../views/CreateView.vue'),
    },
    {
      path: '/edit',
      name: 'edit',
      meta: { roles: ['Editor', 'Admin'], title: 'Edit resource' },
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
  if (to.name === 'history' || to.name === 'audit') {
    const project = to.query.project
    const environment = to.query.environment
    if (typeof project === 'string' && project !== scope.projectId) {
      await scope.selectProject(project)
    }
    if (typeof environment === 'string' && project === scope.projectId) {
      scope.selectEnvironment(environment)
    }
  }
  if (to.meta.roles && (!scope.role || !to.meta.roles.includes(scope.role))) {
    return { name: 'home', query: { denied: '1' } }
  }
})

export default router
