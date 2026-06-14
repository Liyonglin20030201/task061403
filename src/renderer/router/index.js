import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/Login.vue')
  },
  {
    path: '/',
    name: 'Layout',
    component: () => import('../views/Layout.vue'),
    redirect: '/library',
    children: [
      {
        path: 'library',
        name: 'Library',
        component: () => import('../views/Library.vue')
      },
      {
        path: 'paper/:id',
        name: 'PdfViewer',
        component: () => import('../views/PdfViewer.vue')
      },
      {
        path: 'tags',
        name: 'Tags',
        component: () => import('../views/Tags.vue')
      },
      {
        path: 'search',
        name: 'Search',
        component: () => import('../views/Search.vue')
      },
      {
        path: 'citation',
        name: 'Citation',
        component: () => import('../views/Citation.vue')
      },
      {
        path: 'reading-stats',
        name: 'ReadingStats',
        component: () => import('../views/ReadingStats.vue')
      },
      {
        path: 'recommendations',
        name: 'Recommendations',
        component: () => import('../views/Recommendations.vue')
      },
      {
        path: 'sync-settings',
        name: 'SyncSettings',
        component: () => import('../views/SyncSettings.vue')
      },
      {
        path: 'recycle-bin',
        name: 'RecycleBin',
        component: () => import('../views/RecycleBin.vue')
      },
      {
        path: 'sync-log',
        name: 'SyncLog',
        component: () => import('../views/SyncLog.vue')
      }
    ]
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const isLoggedIn = localStorage.getItem('user')
  if (to.path !== '/login' && !isLoggedIn) {
    next('/login')
  } else {
    next()
  }
})

export default router
