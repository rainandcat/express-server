import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { useAuth } from '@/auth'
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
  if (
    to.meta.roles &&
    (!auth.user.role || !to.meta.roles.includes(auth.user.role))
  ) {
    return { name: 'home', query: { denied: '1' } }
  }
})

export default router
