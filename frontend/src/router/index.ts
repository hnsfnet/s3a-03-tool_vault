import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/dashboard' },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('@/views/Dashboard.vue'),
    meta: { title: '运营概览', icon: 'DataAnalysis' }
  },
  {
    path: '/tools',
    name: 'tools',
    component: () => import('@/views/Tools.vue'),
    meta: { title: '工具列表', icon: 'Tools' }
  },
  {
    path: '/approvals',
    name: 'approvals',
    component: () => import('@/views/Approvals.vue'),
    meta: { title: '借用审批', icon: 'Checked' }
  },
  {
    path: '/my-records',
    name: 'my-records',
    component: () => import('@/views/MyRecords.vue'),
    meta: { title: '个人借还', icon: 'Tickets' }
  },
]

export default createRouter({
  history: createWebHashHistory(),
  routes
})
